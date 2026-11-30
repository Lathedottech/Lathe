import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Patch } from '@lathe/shared-contracts';
import { buildPorts, loadEngineEnv, type EngineEnv } from './main.js';
import { buildAgentSandboxSpec } from './pipeline/build.js';
import { verifierSandboxSpec } from './pipeline/verify.js';
import { FakeDocker } from './providers/fake-docker.js';
import { trustedHashes } from './providers/tree-hash.js';

/**
 * Wiring tests for the real providers of `buildPorts` (P5-08). Git, tar and the worktree are
 * real (a throwaway repository); only Docker is replaced by a recorder, so these tests assert the
 * exact docker argv without starting a container.
 */
const RUN_ID = '99999999-2222-4333-8444-555555555555';
const SANDBOX_IMAGE = `lathe/sandbox@sha256:${'a'.repeat(64)}`;
const PROXY_IMAGE = `lathe/egress-proxy@sha256:${'b'.repeat(64)}`;

let root: string;
let repo: string;
let base: string;
let later: string;

function git(args: string[], cwd: string): string {
  return execFileSync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env['PATH'] ?? '', SystemRoot: process.env['SystemRoot'] ?? '' },
  }).trim();
}

async function put(rel: string, body: string): Promise<void> {
  const full = path.join(repo, ...rel.split('/'));
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'lathe-p508-'));
  repo = path.join(root, 'repo');
  await mkdir(repo);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  await put('apps/support-desk/src/a.ts', 'export const a = 1;\n');
  await put('packages/application-foundation/src/f.ts', 'export const f = 1;\n');
  await put('packages/verification-harness/src/a.ts', 'export const h = "v1";\n');
  await put('packages/verification-harness/bin/lathe-verify.mjs', '// bin v1\n');
  await put('packages/verification-harness/package.json', '{"name":"h"}\n');
  await put('packages/verification-harness/policies/p.json', '{"min":1}\n');
  await put('packages/shared-contracts/src/c.ts', 'export const c = 1;\n');
  await put('.github/CODEOWNERS', '* @owner\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'base'], repo);
  base = git(['rev-parse', 'HEAD'], repo);
  await put('packages/verification-harness/src/a.ts', 'export const h = "v2-later";\n');
  git(['commit', '-q', '-am', 'later'], repo);
  later = git(['rev-parse', 'HEAD'], repo);
}, 60_000);

afterAll(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
});

function env(): EngineEnv {
  return {
    POSTGRES_HOST: '127.0.0.1',
    POSTGRES_PORT: 5432,
    POSTGRES_DB: 'x',
    LATHE_DB_APP_ROLE: 'x',
    LATHE_DB_APP_PASSWORD: 'x',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
    LATHE_ENGINE_PUBLIC_ORIGIN: 'http://127.0.0.1:4000',
    LATHE_ENGINE_HOST: '127.0.0.1',
    LATHE_ENGINE_PORT: 4000,
    LATHE_ENGINE_ORG_IDS: '',
    LATHE_KIRO_MODE: 'fake',
    LATHE_SANDBOX_IMAGE: SANDBOX_IMAGE,
    LATHE_EGRESS_PROXY_IMAGE: PROXY_IMAGE,
    LATHE_REPO_DIR: repo,
    LATHE_KIRO_SESSION_VOLUME: 'lathe-kiro-session',
    LATHE_VERIFIER_POSTGRES_IMAGE: 'postgres:16',
    LATHE_GITHUB_TOKEN: 'ghp_not_a_real_token_for_tests',
    LATHE_GITHUB_REPO: 'owner/repo',
  } as EngineEnv;
}

const sandboxConfig = {
  image: SANDBOX_IMAGE,
  egressAllowlist: ['runtime.us-east-1.kiro.dev'],
  allowCommands: false,
};

function mountOf(run: readonly string[], target: string): string {
  const m = run.find((a) => a.startsWith('type=') && a.includes(`target=${target}`));
  if (!m) throw new Error(`no mount for ${target}`);
  return m;
}
const sourceOf = (mount: string): string => /source=([^,]+)/.exec(mount)?.[1] ?? '';

describe('loadEngineEnv additions', () => {
  it('defaults the session volume and the verifier Postgres image', () => {
    const parsed = loadEngineEnv({
      POSTGRES_DB: 'x',
      LATHE_DB_APP_ROLE: 'x',
      LATHE_DB_APP_PASSWORD: 'x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      LATHE_ENGINE_PUBLIC_ORIGIN: 'http://127.0.0.1:4000',
      LATHE_KIRO_MODE: 'fake',
      LATHE_SANDBOX_IMAGE: SANDBOX_IMAGE,
      LATHE_EGRESS_PROXY_IMAGE: PROXY_IMAGE,
      LATHE_REPO_DIR: '/repo',
      LATHE_GITHUB_TOKEN: 'x',
      LATHE_GITHUB_REPO: 'o/r',
    });
    expect(parsed.LATHE_KIRO_SESSION_VOLUME).toBe('lathe-kiro-session');
    expect(parsed.LATHE_VERIFIER_POSTGRES_IMAGE).toBe('postgres:16');
  });
});

describe('real agent sandbox', () => {
  it('starts a hardened sandbox over a worktree, collects the patch from it and cleans up', async () => {
    const docker = new FakeDocker({ realOthers: true });
    const ports = buildPorts(env(), base, docker);
    const sandbox = await ports.buildSandboxes.create(buildAgentSandboxSpec(sandboxConfig), {
      targetApp: 'support-desk',
      baseCommit: base as never,
      runId: RUN_ID,
      taskKey: 'T1',
      priorPatch: undefined,
    });
    const calls = docker.dockerCalls;
    const net = calls.find((c) => c[0] === 'network' && c[1] === 'create') ?? [];
    expect(net).toContain('--internal');
    expect(net).toContain(`lathe.run=${RUN_ID}`);
    expect(net).toContain('lathe.role=agent');
    const proxy = calls.find((c) => c[0] === 'run' && c.includes(PROXY_IMAGE)) ?? [];
    expect(proxy).toContain(`lathe.run=${RUN_ID}`);
    const run = calls.find((c) => c[0] === 'run' && c.includes(SANDBOX_IMAGE)) ?? [];
    const joined = run.join(' ');
    for (const flag of [
      '--user 10001:10001',
      '--cap-drop ALL',
      '--security-opt no-new-privileges',
      '--read-only',
      '--pids-limit 512',
      `--label lathe.run=${RUN_ID}`,
      '--label lathe.role=agent',
      '--entrypoint sleep',
    ])
      expect(joined).toContain(flag);
    expect(joined).not.toMatch(/--privileged|docker\.sock|--network (host|bridge)\b/);
    expect(joined).not.toMatch(/verification-harness|\.github|LATHE_REPO/);
    const mounts = run.filter((_, i) => run[i - 1] === '--mount');
    expect(mounts).toHaveLength(3);
    const app = mountOf(run, '/workspace/app');
    const foundation = mountOf(run, '/workspace/foundation');
    expect(app).not.toContain('readonly');
    expect(foundation).toMatch(/,readonly$/);
    expect(mountOf(run, '/home/agent/.kiro')).toBe(
      'type=volume,source=lathe-kiro-session,target=/home/agent/.kiro',
    );
    // Host side: a worktree outside the repo, with no harness and no .github.
    const appDir = sourceOf(app);
    const worktreeRoot = path.resolve(appDir, '..', '..');
    expect(path.relative(repo, worktreeRoot).startsWith('..')).toBe(true);
    expect(existsSync(path.join(worktreeRoot, 'packages', 'verification-harness'))).toBe(false);
    expect(existsSync(path.join(worktreeRoot, '.github'))).toBe(false);
    expect(await readFile(path.join(appDir, 'src', 'a.ts'), 'utf8')).toBe('export const a = 1;\n');

    // The agent edits the mounted app; the patch comes from the worktree.
    await writeFile(path.join(appDir, 'src', 'new.ts'), 'export const n = 1;\n');
    const patch = await sandbox.collectPatch();
    expect(patch.files).toEqual(['apps/support-desk/src/new.ts']);
    expect(patch.baseCommit).toBe(base);

    await sandbox.destroy();
    expect(existsSync(worktreeRoot)).toBe(false);
    const after = docker.dockerCalls;
    expect(after.some((c) => c[0] === 'rm' && c.includes('-f'))).toBe(true);
    expect(after.some((c) => c[0] === 'network' && c[1] === 'rm')).toBe(true);
    expect(after.some((c) => c[0] === 'ps' && c.includes(`label=lathe.run=${RUN_ID}`))).toBe(true);
  }, 60_000);

  it('applies the prior patch to the fresh worktree', async () => {
    const docker = new FakeDocker({ realOthers: true });
    const ports = buildPorts(env(), base, docker);
    const prior: Patch = {
      baseCommit: base as never,
      diff: [
        'diff --git a/apps/support-desk/src/prior.ts b/apps/support-desk/src/prior.ts',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/apps/support-desk/src/prior.ts',
        '@@ -0,0 +1 @@',
        '+export const p = 1;',
        '',
      ].join('\n'),
      files: ['apps/support-desk/src/prior.ts'],
      sha256: 'd'.repeat(64),
    };
    const sandbox = await ports.buildSandboxes.create(buildAgentSandboxSpec(sandboxConfig), {
      targetApp: 'support-desk',
      baseCommit: base as never,
      runId: RUN_ID,
      taskKey: 'T2',
      priorPatch: prior,
    });
    const run = docker.dockerCalls.find((c) => c[0] === 'run' && c.includes(SANDBOX_IMAGE)) ?? [];
    const appDir = sourceOf(mountOf(run, '/workspace/app'));
    expect(await readFile(path.join(appDir, 'src', 'prior.ts'), 'utf8')).toBe(
      'export const p = 1;\n',
    );
    await sandbox.destroy();
  }, 60_000);

  it('removes the worktree and sweeps the run labels when docker fails', async () => {
    let appDir = '';
    const docker = new FakeDocker({
      realOthers: true,
      respond: (args) => {
        if (args[0] === 'run' && args.includes(SANDBOX_IMAGE)) {
          appDir = sourceOf(mountOf(args, '/workspace/app'));
          return { code: 125, stderr: 'no space left' };
        }
        return undefined;
      },
    });
    const ports = buildPorts(env(), base, docker);
    await expect(
      ports.plannerSandboxes.create(RUN_ID, { targetApp: 'support-desk' }),
    ).rejects.toThrow(/docker run failed/);
    expect(appDir).not.toBe('');
    expect(existsSync(path.resolve(appDir, '..', '..'))).toBe(false);
    expect(docker.dockerCalls.some((c) => c[0] === 'ps')).toBe(true);
  }, 60_000);

  it('lists the run containers with the agent role', async () => {
    const docker = new FakeDocker({
      respond: (args) => (args[0] === 'ps' ? { code: 0, stdout: 'abc\ndef\n' } : undefined),
    });
    const ports = buildPorts(env(), base, docker);
    expect(await ports.verifierSandboxes.liveAgentSandboxes(RUN_ID)).toEqual(['abc', 'def']);
    const ps = docker.dockerCalls.find((c) => c[0] === 'ps') ?? [];
    expect(ps).toContain(`label=lathe.run=${RUN_ID}`);
    expect(ps).toContain('label=lathe.role=agent');
  });
});

describe('real verifier sandbox', () => {
  it('exports the base commit as the image build context, keeps the patch out of it and applies it in the container', async () => {
    const docker = new FakeDocker({
      realOthers: true,
      respond: (args) => (args[0] === 'image' ? { code: 1 } : undefined),
    });
    const ports = buildPorts(env(), later, docker);
    const patch: Patch = {
      baseCommit: base as never,
      diff: [
        'diff --git a/apps/support-desk/src/b.ts b/apps/support-desk/src/b.ts',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/apps/support-desk/src/b.ts',
        '@@ -0,0 +1 @@',
        '+export const b = 2;',
        '',
      ].join('\n'),
      files: ['apps/support-desk/src/b.ts'],
      sha256: 'e'.repeat(64),
    };
    const verifier = await ports.verifierSandboxes.create(
      verifierSandboxSpec({ image: SANDBOX_IMAGE }),
      {
        targetApp: 'support-desk',
        baseCommit: base as never,
        harnessRef: base as never,
        runId: RUN_ID,
        patch,
        patchFile: '/tmp/lathe-agent.patch',
      },
    );
    const run = docker.dockerCalls.find((c) => c[0] === 'run') ?? [];
    const joined = run.join(' ');
    expect(joined).toContain('lathe.role=verifier');
    expect(joined).toContain('--network lathe-vnet-');
    expect(joined).not.toMatch(/kiro|--network none|HTTPS_PROXY|docker\.sock/i);
    expect(joined).toContain('type=volume,source=lathe-vw-');
    const build = docker.dockerCalls.find((c) => c[0] === 'build') ?? [];
    const tree = build.at(-1) ?? '';
    expect(docker.dockerCalls.some((c) => c.includes('git') && c.includes('apply'))).toBe(true);
    expect(path.relative(repo, tree).startsWith('..')).toBe(true);
    // Harness from the BASE commit even though HEAD (`later`) changed it.
    expect(await readFile(path.join(tree, 'packages/verification-harness/src/a.ts'), 'utf8')).toBe(
      'export const h = "v1";\n',
    );
    // The patch is not in the build context; it is a bind-mounted file applied inside the container.
    expect(existsSync(path.join(tree, 'apps/support-desk/src/b.ts'))).toBe(false);
    expect(joined).toContain('target=/tmp/lathe-agent.patch,readonly');
    expect(existsSync(path.join(tree, '.git'))).toBe(false);
    const expected = await trustedHashes(tree);
    expect(await verifier.harnessSha256()).toBe(expected.harnessSha256);
    expect(await verifier.policySha256()).toBe(expected.policySha256);
    await verifier.destroy();
    expect(existsSync(path.dirname(tree))).toBe(false);
  }, 60_000);

  it('refuses a patch that does not apply in the container and leaves nothing behind', async () => {
    const docker = new FakeDocker({
      realOthers: true,
      respond: (args) => (args.includes('apply') ? { code: 1, stderr: 'no' } : undefined),
    });
    const ports = buildPorts(env(), base, docker);
    const bad: Patch = {
      baseCommit: base as never,
      diff: [
        'diff --git a/apps/support-desk/src/a.ts b/apps/support-desk/src/a.ts',
        '--- a/apps/support-desk/src/a.ts',
        '+++ b/apps/support-desk/src/a.ts',
        '@@ -1 +1 @@',
        '-export const a = 999;',
        '+export const a = 2;',
        '',
      ].join('\n'),
      files: ['apps/support-desk/src/a.ts'],
      sha256: 'f'.repeat(64),
    };
    await expect(
      ports.verifierSandboxes.create(verifierSandboxSpec({ image: SANDBOX_IMAGE }), {
        targetApp: 'support-desk',
        baseCommit: base as never,
        harnessRef: base as never,
        runId: RUN_ID,
        patch: bad,
        patchFile: '/tmp/lathe-agent.patch',
      }),
    ).rejects.toMatchObject({ code: 'unsafe_state' });
    expect(docker.dockerCalls.some((c) => c[0] === 'ps')).toBe(true);
  }, 60_000);
});
