import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Patch } from '@lathe/shared-contracts';
import { buildPorts, type EngineEnv } from '../main.js';
import { verifierSandboxSpec } from '../pipeline/verify.js';
import { hostCommandRunner } from './fake-docker.js';

/**
 * Opt-in live test (`LATHE_LIVE_DOCKER=1`): starts a real verifier with an ephemeral Postgres on
 * an internal network, runs `node --version` inside, kills, reads a file, and destroys everything.
 * The image needs `node`; set `LATHE_LIVE_VERIFIER_IMAGE` to a digest-pinned reference, or the test
 * uses the local `node:22-slim`.
 */
const live = process.env['LATHE_LIVE_DOCKER'] === '1';
const RUN_ID = `live-${String(Date.now())}`;

function sh(command: string, args: string[], cwd?: string): string {
  return execFileSync(command, args, { encoding: 'utf8', cwd }).trim();
}

describe.skipIf(!live)('live verifier sandbox (Docker)', () => {
  it('starts a verifier with ephemeral Postgres, runs node, kills, reads, destroys', async () => {
    const repo = sh('git', ['rev-parse', '--show-toplevel']);
    const head = sh('git', ['rev-parse', 'HEAD'], repo);
    const image =
      process.env['LATHE_LIVE_VERIFIER_IMAGE'] ??
      sh('docker', ['image', 'inspect', 'node:22-slim', '--format', '{{index .RepoDigests 0}}']);
    const env = {
      LATHE_REPO_DIR: repo,
      LATHE_SANDBOX_IMAGE: image,
      LATHE_EGRESS_PROXY_IMAGE: image,
      LATHE_KIRO_SESSION_VOLUME: 'lathe-kiro-session',
      LATHE_VERIFIER_POSTGRES_IMAGE: process.env['LATHE_LIVE_POSTGRES_IMAGE'] ?? 'postgres:16',
      LATHE_KIRO_MODE: 'fake',
      LATHE_GITHUB_TOKEN: 'unused',
      LATHE_GITHUB_REPO: 'owner/repo',
    } as unknown as EngineEnv;
    const ports = buildPorts(env, head, hostCommandRunner);
    const patch: Patch = {
      baseCommit: head as never,
      diff: [
        'diff --git a/apps/workspace/live-test.txt b/apps/workspace/live-test.txt',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/apps/workspace/live-test.txt',
        '@@ -0,0 +1 @@',
        '+live',
        '',
      ].join('\n'),
      files: ['apps/workspace/live-test.txt'],
      sha256: '0'.repeat(64),
    };
    const verifier = await ports.verifierSandboxes.create(verifierSandboxSpec({ image }), {
      targetApp: 'workspace',
      baseCommit: head as never,
      harnessRef: head as never,
      runId: RUN_ID,
      patch,
      patchFile: '/tmp/lathe-agent.patch',
    });
    let tempDir: string | undefined;
    try {
      await verifier.startEphemeralPostgres();
      const node = await verifier.exec(['node', '--version'], { timeoutMs: 60_000 });
      expect(node.exitCode).toBe(0);
      expect(node.stdout.trim()).toMatch(/^v\d+\.\d+\.\d+$/);
      // The patch file is mounted and the tree has the patch applied.
      const mounted = await verifier.exec(
        ['sh', '-c', 'cat /tmp/lathe-agent.patch | head -n 1; cat apps/workspace/live-test.txt'],
        { timeoutMs: 60_000 },
      );
      expect(mounted.stdout).toContain('live-test.txt');
      expect(mounted.stdout).toContain('live');
      // The Postgres alias resolves on the internal network.
      const dns = await verifier.exec(['sh', '-c', 'getent hosts postgres'], { timeoutMs: 60_000 });
      expect(dns.exitCode).toBe(0);
      // A background process is killed before the file is read.
      await verifier.exec(['sh', '-c', 'echo hi > /tmp/lathe-live.txt; sleep 300 &'], {
        timeoutMs: 60_000,
      });
      await verifier.killAll();
      expect(await verifier.readFile('/tmp/lathe-live.txt')).toBe('hi\n');
      expect(await verifier.readFile('/tmp/does-not-exist.json')).toBeNull();
      expect(await verifier.harnessSha256()).toMatch(/^[a-f0-9]{64}$/);
      const inspect = sh('docker', [
        'inspect',
        verifier.id,
        '--format',
        '{{range .Mounts}}{{.Source}}\n{{end}}',
      ]);
      tempDir = path.dirname(inspect.split(/\r?\n/).find((l) => l.endsWith(`${path.sep}w`)) ?? '');
    } finally {
      await verifier.destroy();
    }
    const leftover = sh('docker', ['ps', '-aq', '--filter', `label=lathe.run=${RUN_ID}`]);
    const nets = sh('docker', ['network', 'ls', '-q', '--filter', `label=lathe.run=${RUN_ID}`]);
    expect(leftover).toBe('');
    expect(nets).toBe('');
    if (tempDir !== undefined && tempDir !== '.') expect(existsSync(tempDir)).toBe(false);
  }, 240_000);
});
