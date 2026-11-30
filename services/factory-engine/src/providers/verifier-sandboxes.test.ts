import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SandboxSpec, type Patch } from '@lathe/shared-contracts';
import { verifierSandboxSpec } from '../pipeline/verify.js';
import { FakeDocker, type FakeDockerOptions } from './fake-docker.js';
import { trustedHashes } from './tree-hash.js';
import { ProviderError } from './docker.js';
import { createVerifierSandboxProvider, type VerifierSandboxDeps } from './verifier-sandboxes.js';

const IMAGE = `lathe/sandbox@sha256:${'a'.repeat(64)}`;
const COMMIT = 'b'.repeat(40);
const RUN_ID = '11111111-2222-4333-8444-555555555555';
const PATCH_FILE = '/tmp/lathe-agent.patch';
const roots: string[] = [];

async function tempRoot(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'lathe-vtest-'));
  roots.push(dir);
  return dir;
}
afterEach(async () => {
  for (const r of roots.splice(0)) await rm(r, { recursive: true, force: true });
});

async function writeTree(dir: string): Promise<void> {
  const files: Record<string, string> = {
    'packages/verification-harness/src/a.ts': 'export const a = 1;\n',
    'packages/verification-harness/bin/lathe-verify.mjs': '// bin\n',
    'packages/verification-harness/package.json': '{"name":"h"}\n',
    'packages/verification-harness/policies/p.json': '{"min":1}\n',
    'packages/shared-contracts/src/c.ts': 'export const c = 1;\n',
    'apps/support-desk/src/a.ts': 'export const x = 1;\n',
  };
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(dir, ...rel.split('/'));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }
}

const patch: Patch = {
  baseCommit: COMMIT,
  diff: 'diff --git a/apps/support-desk/src/a.ts b/apps/support-desk/src/a.ts\n',
  files: ['apps/support-desk/src/a.ts'],
  sha256: 'c'.repeat(64),
};

interface Harness {
  readonly docker: FakeDocker;
  readonly deps: VerifierSandboxDeps;
  readonly events: string[];
  readonly removed: string[];
  readonly exported: { commit: string; dir: string }[];
}

async function harness(
  respond?: FakeDockerOptions['respond'],
  overrides: Partial<VerifierSandboxDeps> = {},
): Promise<Harness> {
  const events: string[] = [];
  const removed: string[] = [];
  const exported: { commit: string; dir: string }[] = [];
  const docker = new FakeDocker({
    respond: (args, calls) => {
      events.push(args.join(' '));
      return (
        respond?.(args, calls) ??
        (args.includes('cat') ? { code: 0, stdout: '{"report":true}\n' } : undefined)
      );
    },
  });
  const deps: VerifierSandboxDeps = {
    runner: docker,
    dockerEnv: { PATH: '/bin' },
    buildRunArgs: (spec, context) => realBuildArgs(spec, context),
    exportTree: async (commit, dir) => {
      exported.push({ commit, dir });
      await writeTree(dir);
    },
    verifierDockerfile: '/repo/integrations/kiro/sandbox-image/verifier.Dockerfile',
    removeDir: async (dir) => {
      removed.push(dir);
      await rm(dir, { recursive: true, force: true });
    },
    postgresImage: 'postgres:16',
    repoDir: path.join(tmpdir(), 'lathe-vtest-repo-that-does-not-contain-temp'),
    newId: () => 'abc123def456',
    newSecret: () => 'secret-password-value',
    sleep: () => Promise.resolve(),
    tempRoot: await tempRoot(),
    readyAttempts: 3,
    ...overrides,
  };
  return { docker, deps, events, removed, exported };
}

// `buildSandboxRunArgs` of @lathe/kiro-integration is injected by main.ts. The tests use a
// stand-in with the same observable shape for the parts the provider post-processes.
function realBuildArgs(
  specInput: unknown,
  ctx: { name: string; hostMounts: Readonly<Record<string, string>> },
): string[] {
  const spec = SandboxSpec.parse(specInput);
  const args = [
    'run',
    '-d',
    '--name',
    ctx.name,
    '--user',
    '10001:10001',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--cpus',
    String(spec.limits.cpus),
    '--memory',
    `${spec.limits.memoryMb}m`,
    '--pids-limit',
    String(spec.limits.pids),
    '--network',
    'none',
  ];
  for (const m of spec.mounts)
    args.push(
      '--mount',
      `type=bind,source=${ctx.hostMounts[m.source] ?? ''},target=${m.containerPath}`,
    );
  args.push(
    '-e',
    'HOME=/tmp',
    '-e',
    'LATHE_SANDBOX=1',
    '--entrypoint',
    'sleep',
    spec.image,
    'infinity',
  );
  return args;
}

const create = (h: Harness): ReturnType<typeof createCall> => createCall(h);
async function createCall(h: Harness) {
  const provider = createVerifierSandboxProvider(h.deps, () => Promise.resolve([]));
  return provider.create(verifierSandboxSpec({ image: IMAGE }), {
    targetApp: 'support-desk',
    baseCommit: COMMIT as never,
    harnessRef: COMMIT as never,
    runId: RUN_ID,
    patch,
    patchFile: PATCH_FILE,
  });
}

describe('verifier sandbox argv', () => {
  it('starts a hardened verifier with no Kiro session, no egress and the harness from the base commit', async () => {
    const h = await harness();
    await create(h);
    expect(h.exported).toHaveLength(1);
    expect(h.exported[0]?.commit).toBe(COMMIT);
    const calls = h.docker.dockerCalls;
    const net = calls.find((c) => c[0] === 'network' && c[1] === 'create') ?? [];
    expect(net).toContain('--internal');
    expect(net).toContain(`lathe.run=${RUN_ID}`);
    expect(net).toContain('lathe.role=verifier');
    const run = calls.find((c) => c[0] === 'run') ?? [];
    const joined = run.join(' ');
    for (const flag of [
      '--cap-drop ALL',
      '--security-opt no-new-privileges',
      '--read-only',
      '--user 10001:10001',
      '--pids-limit 1024',
      `--label lathe.run=${RUN_ID}`,
      '--label lathe.role=verifier',
    ])
      expect(joined).toContain(flag);
    expect(joined).not.toMatch(/--network none/);
    expect(run[run.indexOf('--network') + 1]).toBe('lathe-vnet-abc123def456');
    expect(joined).not.toMatch(/kiro-session|\.kiro|HTTPS?_PROXY|KIRO_API_KEY|docker\.sock/i);
    expect(joined).not.toContain('--privileged');
    const mounts = run.filter((_, i) => run[i - 1] === '--mount');
    expect(mounts).toHaveLength(2);
    expect(mounts[0]).toBe('type=volume,source=lathe-vw-abc123def456,target=/workspace');
    expect(joined).toContain(`lathe/verifier:${COMMIT.slice(0, 12)} infinity`);
    expect(joined).not.toContain(IMAGE);
    expect(joined).toContain('--tmpfs /tmp:rw');
    expect(joined).not.toMatch(/--network none|--privileged/);
    expect(mounts[1]).toMatch(
      /^type=bind,source=.+agent\.patch,target=\/tmp\/lathe-agent\.patch,readonly$/,
    );
    // Nothing from the host repo is mounted.
    for (const m of mounts) expect(m).not.toContain('lathe-vtest-repo');
  });

  it('hashes the harness and policy from the base-commit export', async () => {
    const h = await harness();
    const handle = await create(h);
    const reference = await tempRoot();
    await writeTree(reference);
    const expected = await trustedHashes(reference);
    expect(await handle.harnessSha256()).toBe(expected.harnessSha256);
    expect(await handle.policySha256()).toBe(expected.policySha256);
  });

  it('maps lathe-verify to the harness in the tree and passes the database URL by name only', async () => {
    const h = await harness();
    const handle = await create(h);
    const argv = ['lathe-verify', 'support-desk', '--worktree', '/workspace', '--commit', COMMIT];
    await handle.exec(argv, { timeoutMs: 1000 });
    const call = h.docker.calls.at(-1);
    expect(call?.args.slice(0, 4)).toEqual(['exec', '--workdir', '/workspace', '-e']);
    expect(call?.args[4]).toBe('DATABASE_URL');
    expect(call?.args).toContain('node');
    expect(call?.args).toContain('/workspace/packages/verification-harness/bin/lathe-verify.mjs');
    expect(call?.args.join(' ')).not.toContain('secret-password-value');
    expect(call?.env['DATABASE_URL']).toContain('@postgres:5432/lathe_verify');
  });

  it('refuses to read before killAll, and kills before it reads', async () => {
    const h = await harness((args) =>
      args.join(' ').includes('/proc') ? { code: 0, stdout: '0\n' } : undefined,
    );
    const handle = await create(h);
    await expect(handle.readFile('/tmp/lathe-verify-report.json')).rejects.toMatchObject({
      code: 'unsafe_state',
    });
    await handle.killAll();
    expect(await handle.readFile('/tmp/lathe-verify-report.json')).toBe('{"report":true}\n');
    const calls = h.docker.dockerCalls;
    const kill = calls.findIndex((c) => c.includes('kill -KILL -1'));
    expect(kill).toBeGreaterThan(-1);
    const read = calls.findIndex((c) => c.includes('cat'));
    expect(read).toBeGreaterThan(kill);
  });

  it('fails killAll while processes remain', async () => {
    const h = await harness((args) =>
      args.join(' ').includes('/proc') ? { code: 0, stdout: '2\n' } : undefined,
    );
    const handle = await create(h);
    await expect(handle.killAll()).rejects.toMatchObject({ code: 'kill_incomplete' });
    await expect(handle.readFile('/tmp/x')).rejects.toBeInstanceOf(ProviderError);
  });

  it('returns null for a missing report file', async () => {
    const h = await harness((args) => {
      const s = args.join(' ');
      if (s.includes('/proc')) return { code: 0, stdout: '0\n' };
      if (args.includes('test')) return { code: 1 };
      return undefined;
    });
    const handle = await create(h);
    await handle.killAll();
    expect(await handle.readFile('/tmp/lathe-verify-report.json')).toBeNull();
  });
});

describe('ephemeral Postgres', () => {
  it('starts hardened Postgres on the internal network and waits for TCP readiness', async () => {
    let ready = 0;
    const h = await harness((args) => {
      if (args.includes('pg_isready')) return { code: ++ready < 3 ? 2 : 0 };
      return undefined;
    });
    const handle = await create(h);
    await handle.startEphemeralPostgres();
    const run = h.docker.calls.find(
      (c) => c.args[0] === 'run' && c.args.includes('lathe-pg-abc123def456'),
    );
    const joined = (run?.args ?? []).join(' ');
    for (const flag of [
      '--cap-drop ALL',
      '--security-opt no-new-privileges',
      '--read-only',
      '--network lathe-vnet-abc123def456',
      '--network-alias postgres',
      'lathe.role=postgres',
      `lathe.run=${RUN_ID}`,
    ])
      expect(joined).toContain(flag);
    expect(joined).not.toContain('secret-password-value');
    expect(run?.env['POSTGRES_PASSWORD']).toBe('secret-password-value');
    expect(h.docker.dockerCalls.filter((c) => c.includes('pg_isready'))).toHaveLength(3);
    expect(h.docker.dockerCalls.find((c) => c.includes('pg_isready'))).toContain('127.0.0.1');
  });

  it('fails when Postgres never becomes ready', async () => {
    const h = await harness((args) => (args.includes('pg_isready') ? { code: 2 } : undefined));
    const handle = await create(h);
    await expect(handle.startEphemeralPostgres()).rejects.toMatchObject({
      code: 'postgres_not_ready',
    });
  });
});

describe('cleanup', () => {
  it('destroy sweeps the run labels and removes the temp dir, once', async () => {
    const h = await harness((args) =>
      args[0] === 'ps'
        ? { code: 0, stdout: 'cid1\n' }
        : args[0] === 'network' && args[1] === 'ls'
          ? { code: 0, stdout: 'nid1\n' }
          : undefined,
    );
    const handle = await create(h);
    await handle.destroy();
    await handle.destroy();
    const calls = h.docker.dockerCalls;
    expect(calls.filter((c) => c[0] === 'rm')).toHaveLength(2); // postgres sweep, verifier sweep
    expect(calls).toContainEqual(['rm', '-f', '-v', 'cid1']);
    expect(calls).toContainEqual(['network', 'rm', 'nid1']);
    expect(calls.some((c) => c.includes(`label=lathe.run=${RUN_ID}`))).toBe(true);
    expect(h.removed).toHaveLength(1);
    expect(existsSync(h.removed[0] ?? '')).toBe(false);
  });

  it('cleans up and rethrows when the container cannot start', async () => {
    const h = await harness((args) =>
      args[0] === 'run' ? { code: 125, stderr: 'boom' } : undefined,
    );
    await expect(create(h)).rejects.toMatchObject({ code: 'docker_failed' });
    expect(h.removed).toHaveLength(1);
    expect(h.docker.dockerCalls.some((c) => c[0] === 'ps')).toBe(true);
  });

  it('applies the patch inside the container and cleans up when it does not apply', async () => {
    const h = await harness((args) =>
      args.includes('apply') ? { code: 1, stderr: 'x' } : undefined,
    );
    await expect(create(h)).rejects.toMatchObject({ code: 'unsafe_state' });
    expect(h.docker.dockerCalls.some((c) => c.includes('git') && c.includes('apply'))).toBe(true);
    expect(h.removed).toHaveLength(1);
  });
  it('builds the per-commit image once from the export and reuses it', async () => {
    let present = false;
    const h = await harness((args) => {
      if (args[0] === 'image') return { code: present ? 0 : 1 };
      if (args[0] === 'build') present = true;
      return undefined;
    });
    const provider = createVerifierSandboxProvider(h.deps, () => Promise.resolve([]));
    const input = {
      targetApp: 'support-desk',
      baseCommit: COMMIT as never,
      harnessRef: COMMIT as never,
      runId: RUN_ID,
      patch,
      patchFile: PATCH_FILE,
    };
    const spec = verifierSandboxSpec({ image: IMAGE });
    await provider.create(spec, input);
    await provider.create(spec, input);
    const builds = h.docker.dockerCalls.filter((c) => c[0] === 'build');
    expect(builds).toHaveLength(1);
    const b = builds[0] ?? [];
    expect(b).toContain(`lathe/verifier:${COMMIT.slice(0, 12)}`);
    expect(b).toContain(`lathe.base=${COMMIT}`);
    expect(b[b.indexOf('-f') + 1]).toMatch(/verifier\.Dockerfile$/);
    expect(b.at(-1)).toBe(h.exported[0]?.dir);
    expect(h.docker.dockerCalls.filter((c) => c[0] === 'image')).toHaveLength(1);
  });
  it('reuses an existing image without building', async () => {
    const h = await harness();
    await create(h);
    expect(h.docker.dockerCalls.some((c) => c[0] === 'build')).toBe(false);
  });

  it('refuses a verifier spec that carries the Kiro session', async () => {
    const h = await harness();
    const provider = createVerifierSandboxProvider(h.deps, () => Promise.resolve([]));
    const bad = { ...verifierSandboxSpec({ image: IMAGE }), purpose: 'agent' as const };
    await expect(
      provider.create(bad as never, {
        targetApp: 'support-desk',
        baseCommit: COMMIT as never,
        harnessRef: COMMIT as never,
        runId: RUN_ID,
        patch,
        patchFile: PATCH_FILE,
      }),
    ).rejects.toMatchObject({ code: 'unsafe_state' });
    expect(h.removed).toHaveLength(1);
  });

  it('exec reports a timeout as timedOut without throwing', async () => {
    const h = await harness();
    const inner = new FakeDocker();
    const hanging = {
      run: (
        command: string,
        args: readonly string[],
        options?: { env?: Record<string, string> },
      ) =>
        args[0] === 'exec' && args.includes('sleep')
          ? new Promise<never>(() => undefined)
          : inner.run(command, args, options),
    };
    const handle = await createCall({ ...h, deps: { ...h.deps, runner: hanging } });
    expect(await handle.exec(['sleep', '5'], { timeoutMs: 10 })).toMatchObject({
      timedOut: true,
      exitCode: null,
    });
  });
});
