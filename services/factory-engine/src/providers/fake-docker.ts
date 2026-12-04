import { execFile } from 'node:child_process';
import type { CommandRunnerPort } from './docker.js';

/** Test fixture: a command runner that records docker calls and never starts Docker. */
export interface RecordedCall {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

export interface FakeDockerOptions {
  /** Decides the result of a docker call. Default: exit 0 with empty output. */
  readonly respond?: (
    args: readonly string[],
    calls: readonly RecordedCall[],
  ) => { code: number | null; stdout?: string; stderr?: string } | undefined;
  /** Commands other than `docker` run for real (git, tar) when true. Default: fake too. */
  readonly realOthers?: boolean;
}

export class FakeDocker implements CommandRunnerPort {
  readonly calls: RecordedCall[] = [];
  constructor(private readonly options: FakeDockerOptions = {}) {}

  /** Docker calls only, as argument lists. */
  get dockerCalls(): readonly (readonly string[])[] {
    return this.calls.filter((c) => c.command === 'docker').map((c) => c.args);
  }

  run(
    command: string,
    args: readonly string[],
    options?: { env?: Readonly<Record<string, string>>; cwd?: string },
  ): Promise<{ code: number | null; stdout: string; stderr: string }> {
    if (command !== 'docker' && this.options.realOthers) return realExec(command, args, options);
    this.calls.push({ command, args: [...args], env: { ...(options?.env ?? {}) } });
    const r = command === 'docker' ? this.options.respond?.(args, this.calls) : undefined;
    return Promise.resolve({
      code: r?.code ?? 0,
      stdout: r?.stdout ?? '',
      stderr: r?.stderr ?? '',
    });
  }
}

/** Test fixture: runs every command for real (the opt-in live Docker test). */
export const hostCommandRunner: CommandRunnerPort = {
  run: (command, args, options) => realExec(command, args, options),
};

function realExec(
  command: string,
  args: readonly string[],
  options?: { env?: Readonly<Record<string, string>>; cwd?: string },
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      command,
      [...args],
      {
        env: { ...(options?.env ?? {}) },
        cwd: options?.cwd,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : null;
        resolve({ code, stdout, stderr: error && code === null ? error.message : stderr });
      },
    );
  });
}

/** Index of the first docker call whose argv starts with `prefix`, or -1. */
export function indexOfCall(calls: readonly (readonly string[])[], ...prefix: string[]): number {
  return calls.findIndex((c) => prefix.every((p, i) => c[i] === p));
}
