/**
 * Docker helpers shared by the real sandbox providers (task P5-08). This folder never imports
 * `integrations/*`: `main.ts` injects the Docker, git and worktree implementations through the
 * structural ports below, so the architecture rule "only the composition root imports integrations"
 * holds and the providers are unit-testable with a fake command runner.
 */

/** Same shape as `CommandRunner` of `@lathe/kiro-integration`. */
export interface CommandRunnerPort {
  run(
    command: string,
    args: readonly string[],
    options?: { env?: Readonly<Record<string, string>>; cwd?: string },
  ): Promise<{ code: number | null; stdout: string; stderr: string }>;
}

export type ProviderErrorCode =
  | 'docker_failed'
  | 'docker_timeout'
  | 'invalid_input'
  | 'not_supported'
  | 'patch_not_reproducible'
  | 'kill_incomplete'
  | 'cleanup_incomplete'
  | 'postgres_not_ready'
  | 'unsafe_state';

export class ProviderError extends Error {
  override readonly name = 'ProviderError';
  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

export const LABEL_RUN = 'lathe.run';
export const LABEL_ROLE = 'lathe.role';
export type SandboxRole = 'agent' | 'verifier' | 'postgres';

/** Default for every docker call that has no explicit timeout. */
export const DEFAULT_DOCKER_TIMEOUT_MS = 120_000;

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** A run id ends up in a docker label and a filter: only a conservative alphabet is accepted. */
export function assertRunId(runId: string): void {
  if (!RUN_ID.test(runId)) throw new ProviderError('invalid_input', 'run id is not label-safe');
}

export function labelArgs(runId: string, role: SandboxRole): string[] {
  assertRunId(runId);
  return ['--label', `${LABEL_RUN}=${runId}`, '--label', `${LABEL_ROLE}=${role}`];
}

/** Rejects after `ms`. The underlying process is stopped later by removing its container. */
export function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ProviderError('docker_timeout', `${what} timed out after ${String(ms)} ms`));
    }, ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/**
 * Wraps a command runner for one run and role: every `docker run` and `docker network create`
 * carries the `lathe.run` and `lathe.role` labels, and every call has a timeout. Used to hand
 * the existing `DockerSandboxRunner` (which builds its own argv) the labels it does not know.
 */
export function labellingRunner(
  inner: CommandRunnerPort,
  runId: string,
  role: SandboxRole,
  timeoutMs: number = DEFAULT_DOCKER_TIMEOUT_MS,
): CommandRunnerPort {
  const labels = labelArgs(runId, role);
  return {
    run: (command, args, options) => {
      let finalArgs = args;
      if (command === 'docker' && args[0] === 'run')
        finalArgs = ['run', ...labels, ...args.slice(1)];
      else if (command === 'docker' && args[0] === 'network' && args[1] === 'create')
        finalArgs = ['network', 'create', ...labels, ...args.slice(2)];
      return withTimeout(
        inner.run(command, finalArgs, options),
        timeoutMs,
        `${command} ${args[0] ?? ''}`.trim(),
      );
    },
  };
}

/** Thin docker client: fixed client environment, explicit timeout, no shell. */
export class DockerClient {
  constructor(
    private readonly runner: CommandRunnerPort,
    private readonly dockerEnv: Readonly<Record<string, string>>,
    private readonly defaultTimeoutMs: number = DEFAULT_DOCKER_TIMEOUT_MS,
  ) {}

  /** `extraEnv` reaches the docker client only, so `-e NAME` can forward a value without argv exposure. */
  run(
    args: readonly string[],
    options: { timeoutMs?: number; extraEnv?: Readonly<Record<string, string>> } = {},
  ): Promise<{ code: number | null; stdout: string; stderr: string }> {
    return withTimeout(
      this.runner.run('docker', args, { env: { ...this.dockerEnv, ...(options.extraEnv ?? {}) } }),
      options.timeoutMs ?? this.defaultTimeoutMs,
      `docker ${args[0] ?? ''}`.trim(),
    );
  }

  /** Runs and throws a `docker_failed` error on a non-zero exit. */
  async must(
    args: readonly string[],
    options: { timeoutMs?: number; extraEnv?: Readonly<Record<string, string>> } = {},
  ): Promise<string> {
    const r = await this.run(args, options);
    if (r.code !== 0)
      throw new ProviderError(
        'docker_failed',
        `docker ${args[0] ?? ''} failed: ${r.stderr.trim().slice(0, 300)}`,
      );
    return r.stdout;
  }

  /** Ids of containers (running or not) carrying this run id and role. */
  async containersOf(runId: string, role: SandboxRole): Promise<string[]> {
    assertRunId(runId);
    const out = await this.must([
      'ps',
      '-aq',
      '--filter',
      `label=${LABEL_RUN}=${runId}`,
      '--filter',
      `label=${LABEL_ROLE}=${role}`,
    ]);
    return out.split(/\r?\n/).filter((l) => l.length > 0);
  }

  async networksOf(runId: string, role: SandboxRole): Promise<string[]> {
    assertRunId(runId);
    const out = await this.must([
      'network',
      'ls',
      '-q',
      '--filter',
      `label=${LABEL_RUN}=${runId}`,
      '--filter',
      `label=${LABEL_ROLE}=${role}`,
    ]);
    return out.split(/\r?\n/).filter((l) => l.length > 0);
  }

  /**
   * Removes every container and network with the run label and role. Idempotent. Throws a
   * `cleanup_incomplete` error naming what could not be removed, after trying everything.
   */
  async sweep(runId: string, role: SandboxRole): Promise<void> {
    const failures: string[] = [];
    const attempt = async (args: string[]): Promise<void> => {
      try {
        const r = await this.run(args);
        if (r.code !== 0 && !/no such/i.test(r.stderr))
          failures.push(`${args.slice(0, 2).join(' ')}: ${r.stderr.trim().slice(0, 200)}`);
      } catch (cause) {
        failures.push(`${args.slice(0, 2).join(' ')}: ${(cause as Error).name}`);
      }
    };
    let containers: string[] = [];
    try {
      containers = await this.containersOf(runId, role);
    } catch (cause) {
      failures.push(`ps: ${(cause as Error).name}`);
    }
    if (containers.length > 0) await attempt(['rm', '-f', '-v', ...containers]);
    let networks: string[] = [];
    try {
      networks = await this.networksOf(runId, role);
    } catch (cause) {
      failures.push(`network ls: ${(cause as Error).name}`);
    }
    for (const n of networks) await attempt(['network', 'rm', n]);
    let volumes: string[] = [];
    try {
      const out = await this.must([
        'volume',
        'ls',
        '-q',
        '--filter',
        `label=${LABEL_RUN}=${runId}`,
        '--filter',
        `label=${LABEL_ROLE}=${role}`,
      ]);
      volumes = out.split(/\r?\n/).filter((l) => l.length > 0);
    } catch (cause) {
      failures.push(`volume ls: ${(cause as Error).name}`);
    }
    for (const v of volumes) await attempt(['volume', 'rm', '-f', v]);
    if (failures.length > 0)
      throw new ProviderError('cleanup_incomplete', `cleanup incomplete: ${failures.join('; ')}`);
  }
}
