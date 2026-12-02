import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SandboxSpec, type Patch } from '@lathe/shared-contracts';
import type {
  VerifierHandle,
  VerifierSandboxContext,
  VerifierSandboxProvider,
  VerifyExecResult,
} from '../pipeline/verify.js';
import {
  DockerClient,
  ProviderError,
  assertRunId,
  labelArgs,
  type CommandRunnerPort,
} from './docker.js';
import { trustedHashes } from './tree-hash.js';

/** Where the clean tree (base commit, harness from the base commit, agent patch) is mounted. */
export const VERIFIER_WORKTREE = '/workspace';
/** `lathe-verify` as shipped in the base commit's tree. The verifier never uses an image copy. */
export const VERIFIER_HARNESS_BIN = `${VERIFIER_WORKTREE}/packages/verification-harness/bin/lathe-verify.mjs`;
export const POSTGRES_ALIAS = 'postgres';
export const POSTGRES_DB = 'lathe_verify';

export interface VerifierSandboxDeps {
  readonly runner: CommandRunnerPort;
  readonly dockerEnv: Readonly<Record<string, string>>;
  /** `buildSandboxRunArgs` of `@lathe/kiro-integration` (P4-02). Pure. */
  readonly buildRunArgs: (
    spec: unknown,
    context: { name: string; hostMounts: Readonly<Record<string, string>> },
  ) => string[];
  /** Exports the tree of a commit into an empty directory (`createTreeExporter`). */
  readonly exportTree: (commit: string, dir: string) => Promise<void>;
  /** Dockerfile of the per-commit verifier image (`verifier.Dockerfile`). Build context is the export. */
  readonly verifierDockerfile: string;
  readonly buildTimeoutMs?: number;
  /** Removes a directory tree, with the Windows fallback of P4-03 (`removeDir`). */
  readonly removeDir: (dir: string) => Promise<void>;
  readonly postgresImage: string;
  readonly repoDir: string;
  readonly newId?: () => string;
  /** Random database password. Never logged, never in an argv: docker reads it from its own env. */
  readonly newSecret?: () => string;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly tempRoot?: string;
  readonly dockerTimeoutMs?: number;
  /** Attempts of `pg_isready` and of the process check after a kill, one second and 200 ms apart. */
  readonly readyAttempts?: number;
}

const VERIFIER_IMAGE = /^lathe\/verifier:[a-f0-9]{12}$/;
const VOLUME_NAME = /^lathe-vw-[a-z0-9]{6,32}$/;
const HOST_PATH = /^(\/|[A-Za-z]:[\\/])[^,"'\r\n\0=]*$/;
const CONTAINER_FILE = /^\/[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
/**
 * Counts live processes with shell builtins only (the image may have no `ps`). PID 1 (`sleep`),
 * this shell and zombies are not counted: PID 1 never reaps, so killed processes stay as zombies.
 */
const COUNT_PROCESSES =
  'n=0; for d in /proc/[0-9]*; do p=${d#/proc/}; [ "$p" = 1 ] && continue; [ "$p" = "$$" ] && continue; [ -r "$d/status" ] || continue; z=0; while IFS= read -r l; do case $l in "State:"*Z*) z=1;; esac; done < "$d/status"; [ "$z" = 1 ] || n=$((n+1)); done; echo $n';
function checkHostPath(p: string): string {
  if (!HOST_PATH.test(p) || /docker\.sock|\.\.([\\/]|$)/i.test(p))
    throw new ProviderError('invalid_input', 'unsafe host path');
  return p;
}

/**
 * `docker run` argv of the verifier. Starts from the P4-02 builder (`buildSandboxRunArgs`) with
 * the spec's mounts replaced by one mount: the clean tree at `/workspace`, because
 * `lathe-verify --worktree /workspace` needs the whole tree (app, foundation, harness, contracts).
 * Then adds the run labels, the internal network (the builder emits `--network none`) and a
 * read-only bind of the patch file. Exported for the argv tests.
 */
export function verifierRunArgs(
  deps: Pick<VerifierSandboxDeps, 'buildRunArgs'>,
  input: {
    spec: SandboxSpec;
    name: string;
    network: string;
    tree: string;
    patchHostFile: string;
    patchContainerFile: string;
    runId: string;
    /** Per-commit verifier image tag (lathe/verifier:<sha>). Replaces the spec's image. */
    image: string;
    /** Per-run docker volume that receives a copy of the image's /workspace (with node_modules). */
    workVolume: string;
  },
): string[] {
  const { spec } = input;
  if (spec.purpose !== 'verifier')
    throw new ProviderError('unsafe_state', 'a verifier sandbox needs a verifier spec');
  if (
    spec.mounts.some((m) => m.source === 'kiro-session' || m.source === 'kiro-runtime-config') ||
    spec.egressAllowlist.length > 0 ||
    spec.secretEnv.length > 0
  )
    throw new ProviderError(
      'unsafe_state',
      'the verifier spec carries Kiro mounts, egress or secrets',
    );
  const treeSpec = SandboxSpec.parse({
    ...spec,
    mounts: [{ source: 'target-app', containerPath: VERIFIER_WORKTREE, mode: 'rw' }],
  });
  const base = deps.buildRunArgs(treeSpec, {
    name: input.name,
    hostMounts: { 'target-app': checkHostPath(input.tree) },
  });
  const net = base.indexOf('--network');
  if (net < 0 || base[net + 1] !== 'none')
    throw new ProviderError('unsafe_state', 'unexpected network in the verifier run args');
  const entry = base.indexOf('--entrypoint');
  if (entry < 0) throw new ProviderError('unsafe_state', 'unexpected verifier run args');
  const args = [...base];
  args[net + 1] = input.network;
  if (!VERIFIER_IMAGE.test(input.image) || !VOLUME_NAME.test(input.workVolume))
    throw new ProviderError('invalid_input', 'invalid verifier image or volume name');
  // The tree is not mounted: /workspace is a fresh volume copied from the image (no network needed).
  const mountAt = args.findIndex(
    (a, i) => args[i - 1] === '--mount' && a.endsWith(`target=${VERIFIER_WORKTREE}`),
  );
  if (mountAt < 0) throw new ProviderError('unsafe_state', 'unexpected verifier run args');
  args[mountAt] = `type=volume,source=${input.workVolume},target=${VERIFIER_WORKTREE}`;
  // The builder ends with: --entrypoint sleep <image> infinity.
  args[entry + 2] = input.image;
  args.splice(
    entry,
    0,
    '--mount',
    `type=bind,source=${checkHostPath(input.patchHostFile)},target=${input.patchContainerFile},readonly`,
  );
  // 'run', '-d', then the labels.
  args.splice(2, 0, ...labelArgs(input.runId, 'verifier'));
  return args;
}

/** Args of the ephemeral Postgres: hardened, no capabilities, data on tmpfs, internal network only. */
export function postgresRunArgs(input: {
  name: string;
  network: string;
  image: string;
  runId: string;
}): string[] {
  return [
    'run',
    '-d',
    ...labelArgs(input.runId, 'postgres'),
    '--name',
    input.name,
    '--user',
    '999:999',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--read-only',
    '--tmpfs',
    '/var/lib/postgresql/data:rw,noexec,nosuid,uid=999,gid=999,mode=0700,size=512m',
    '--tmpfs',
    '/var/run/postgresql:rw,noexec,nosuid,uid=999,gid=999,mode=0755,size=8m',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--cpus',
    '1',
    '--memory',
    '1024m',
    '--pids-limit',
    '256',
    '--network',
    input.network,
    '--network-alias',
    POSTGRES_ALIAS,
    '-e',
    'POSTGRES_PASSWORD',
    '-e',
    `POSTGRES_DB=${POSTGRES_DB}`,
    input.image,
  ];
}

/**
 * Real verifier sandboxes (P5-08). Each `create` builds a clean tree from the base commit (the
 * harness comes from that commit, never from the patched tree), applies the stored patch, and
 * computes the harness and policy hashes from the unpatched export. It then starts an internal
 * network and the verifier container. `startEphemeralPostgres` adds a Postgres on that network.
 * `destroy` removes everything labelled with the run and the temp directory.
 */
export function createVerifierSandboxProvider(
  deps: VerifierSandboxDeps,
  /** From the agent provider: ids of the run's agent containers that still exist. */
  liveAgentSandboxes: VerifierSandboxProvider['liveAgentSandboxes'],
): VerifierSandboxProvider {
  const docker = new DockerClient(deps.runner, deps.dockerEnv, deps.dockerTimeoutMs);
  const newId = deps.newId ?? ((): string => randomBytes(8).toString('hex'));
  const newSecret = deps.newSecret ?? ((): string => randomBytes(24).toString('hex'));
  const sleep =
    deps.sleep ?? ((ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)));
  const attempts = deps.readyAttempts ?? 30;

  const imageBuilds = new Map<string, Promise<string>>();
  /** Builds lathe/verifier:<sha12> from the export of the base commit once, then reuses it. */
  function ensureVerifierImage(commit: string, context: string): Promise<string> {
    if (!/^[a-f0-9]{40}$/.test(commit)) throw new ProviderError('invalid_input', 'invalid commit');
    const tag = `lathe/verifier:${commit.slice(0, 12)}`;
    let pending = imageBuilds.get(tag);
    if (pending === undefined) {
      pending = (async (): Promise<string> => {
        const have = await docker.run(['image', 'inspect', tag, '--format', '{{.Id}}']);
        if (have.code === 0) return tag;
        await docker.must(
          [
            'build',
            '-f',
            deps.verifierDockerfile,
            '-t',
            tag,
            '--label',
            `lathe.base=${commit}`,
            context,
          ],
          { timeoutMs: deps.buildTimeoutMs ?? 1_800_000 },
        );
        return tag;
      })();
      pending.catch(() => imageBuilds.delete(tag));
      imageBuilds.set(tag, pending);
    }
    return pending;
  }

  async function create(
    specInput: SandboxSpec,
    context: VerifierSandboxContext,
  ): Promise<VerifierHandle> {
    assertRunId(context.runId);
    const spec = SandboxSpec.parse(specInput);
    const id = newId();
    const names = {
      container: `lathe-vfy-${id}`,
      postgres: `lathe-pg-${id}`,
      network: `lathe-vnet-${id}`,
      volume: `lathe-vw-${id}`,
    };
    const root = deps.tempRoot ?? tmpdir();
    const rel = path.relative(path.resolve(deps.repoDir), path.resolve(root));
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)))
      throw new ProviderError('invalid_input', 'the verifier temp root must be outside the repo');
    const tempDir = await mkdtemp(path.join(root, 'lathe-vf-'));
    const tree = path.join(tempDir, 'w');
    const patchHostFile = path.join(tempDir, 'agent.patch');
    const dbPassword = newSecret();
    const dbUrl = `postgres://postgres:${dbPassword}@${POSTGRES_ALIAS}:5432/${POSTGRES_DB}`;
    let hashes: { harnessSha256: string; policySha256: string } | undefined;
    let killed = false;
    let image: string;
    const execIn = (
      argv: readonly string[],
      timeoutMs: number,
      withDb: boolean,
    ): Promise<{ code: number | null; stdout: string; stderr: string }> =>
      docker.run(
        [
          'exec',
          '--workdir',
          VERIFIER_WORKTREE,
          ...(withDb ? ['-e', 'DATABASE_URL'] : []),
          names.container,
          ...argv,
        ],
        { timeoutMs, ...(withDb ? { extraEnv: { DATABASE_URL: dbUrl } } : {}) },
      );

    const cleanup = async (): Promise<void> => {
      const failures: unknown[] = [];
      const step = async (fn: () => Promise<void>): Promise<void> => {
        try {
          await fn();
        } catch (cause) {
          failures.push(cause);
        }
      };
      await step(() => docker.sweep(context.runId, 'postgres'));
      await step(() => docker.sweep(context.runId, 'verifier'));
      await step(() => deps.removeDir(tempDir));
      if (failures.length > 0)
        throw new ProviderError('cleanup_incomplete', 'verifier cleanup incomplete', {
          cause: failures[0],
        });
    };

    try {
      // The harness comes from the trusted base commit. The patch is applied afterwards,
      // and the hashes are taken before it, outside the verifier and before any container exists.
      await deps.exportTree(context.harnessRef, tree);
      hashes = await trustedHashes(tree);
      // The image is built from the unpatched export; the patch never reaches the build context.
      image = await ensureVerifierImage(context.harnessRef, tree);
      await writeFile(patchHostFile, context.patch.diff, 'utf8');
      await docker.must([
        'volume',
        'create',
        ...labelArgs(context.runId, 'verifier'),
        names.volume,
      ]);
      await docker.must([
        'network',
        'create',
        '--internal',
        '--driver',
        'bridge',
        ...labelArgs(context.runId, 'verifier'),
        names.network,
      ]);
      await docker.must(
        verifierRunArgs(deps, {
          spec,
          name: names.container,
          network: names.network,
          tree,
          patchHostFile,
          patchContainerFile: context.patchFile,
          runId: context.runId,
          image,
          workVolume: names.volume,
        }),
      );
      if (context.patch.diff.trim().length > 0) {
        // Applied inside the container, on the volume copy of the base tree. No .git needed.
        const applied = await execIn(
          ['git', 'apply', '--binary', '--whitespace=nowarn', context.patchFile],
          120_000,
          false,
        );
        if (applied.code !== 0)
          throw new ProviderError(
            'unsafe_state',
            'the agent patch does not apply to the base tree',
          );
      }
    } catch (error) {
      await cleanup().catch(() => undefined); // the original error wins
      throw error;
    }
    const trusted = hashes;

    let destroyed: Promise<void> | undefined;
    return {
      id: names.container,
      spec,
      collectPatch(): Promise<Patch> {
        return Promise.reject(
          new ProviderError('not_supported', 'a verifier does not collect patches'),
        );
      },

      async startEphemeralPostgres(): Promise<void> {
        await docker.must(
          postgresRunArgs({
            name: names.postgres,
            network: names.network,
            image: deps.postgresImage,
            runId: context.runId,
          }),
          { extraEnv: { POSTGRES_PASSWORD: dbPassword } },
        );
        for (let i = 0; i < attempts; i++) {
          // TCP, not the socket: the init server of the postgres image listens on the socket only.
          const r = await docker.run([
            'exec',
            names.postgres,
            'pg_isready',
            '-h',
            '127.0.0.1',
            '-U',
            'postgres',
            '-d',
            POSTGRES_DB,
          ]);
          if (r.code === 0) return;
          await sleep(1000);
        }
        throw new ProviderError('postgres_not_ready', 'ephemeral Postgres did not become ready');
      },

      async exec(
        argv: readonly string[],
        options: { readonly timeoutMs: number },
      ): Promise<VerifyExecResult> {
        const [head, ...rest] = argv;
        if (head === undefined) throw new ProviderError('invalid_input', 'empty command');
        // `lathe-verify` is the harness of the base commit's tree, started with node.
        const mapped = head === 'lathe-verify' ? ['node', VERIFIER_HARNESS_BIN, ...rest] : argv;
        try {
          const r = await execIn(mapped, options.timeoutMs, true);
          return { exitCode: r.code, stdout: r.stdout, stderr: r.stderr, timedOut: false };
        } catch (cause) {
          if (cause instanceof ProviderError && cause.code === 'docker_timeout')
            return { exitCode: null, stdout: '', stderr: '', timedOut: true };
          throw cause;
        }
      },

      async killAll(): Promise<void> {
        // SIGKILL to every process the gate user can signal. Exit code ignored: the exec'd shell
        // may be among the signalled processes. The container's PID 1 (`sleep`) is untouched.
        await execIn(['sh', '-c', 'kill -KILL -1'], 30_000, false);
        for (let i = 0; i < attempts; i++) {
          const r = await execIn(['sh', '-c', COUNT_PROCESSES], 30_000, false);
          if (r.code === 0 && r.stdout.trim() === '0') {
            killed = true;
            return;
          }
          await sleep(200);
        }
        throw new ProviderError(
          'kill_incomplete',
          'processes still run in the verifier after kill',
        );
      },

      async readFile(file: string): Promise<string | null> {
        if (!killed)
          throw new ProviderError('unsafe_state', 'readFile before killAll is not allowed');
        if (!CONTAINER_FILE.test(file)) throw new ProviderError('invalid_input', 'unsafe path');
        // `docker cp` cannot read tmpfs mounts (the report lives in /tmp), so the file is read
        // with `cat`. Nothing else runs in the container at this point.
        const exists = await execIn(['test', '-f', file], 30_000, false);
        if (exists.code === 1) return null;
        if (exists.code !== 0)
          throw new ProviderError('docker_failed', 'cannot check the file in the verifier');
        const r = await execIn(['cat', file], 30_000, false);
        if (r.code !== 0) throw new ProviderError('docker_failed', 'cannot read the file');
        return r.stdout;
      },

      harnessSha256: () => Promise.resolve(trusted.harnessSha256),
      policySha256: () => Promise.resolve(trusted.policySha256),

      destroy(): Promise<void> {
        destroyed ??= cleanup();
        return destroyed;
      },
    };
  }

  return { liveAgentSandboxes, create };
}
