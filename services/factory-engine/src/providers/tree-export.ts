import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { ProviderError, withTimeout, type CommandRunnerPort } from './docker.js';

const STEP_TIMEOUT_MS = 120_000;
/** Git (also Git for Windows) reads /dev/null as an empty file. */
const DEV_NULL = '/dev/null';

/** Environment for git and tar on the host: PATH and the Windows system root, nothing else. */
function minimalEnv(hostEnv: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of ['PATH', 'Path', 'SystemRoot']) if (hostEnv[n] !== undefined) out[n] = hostEnv[n];
  return out;
}

/**
 * Exports the tree of `commit` from the trusted repository into `dir` (`git archive` then `tar`).
 * No `.git` is created, so nothing in the exported tree can point back at the host repository.
 * `git` is the safe-git runner of `main.ts` with `cwd` set to the repository.
 */
export function createTreeExporter(options: {
  git: (args: readonly string[], opts: { cwd: string }) => Promise<string>;
  commands: CommandRunnerPort;
  repoDir: string;
  hostEnv: Readonly<Record<string, string>>;
}): (commit: string, dir: string) => Promise<void> {
  return async (commit, dir) => {
    if (!/^[a-f0-9]{40}$/.test(commit))
      throw new ProviderError('invalid_input', 'commit must be 40 hex characters');
    const parent = path.dirname(dir);
    const tarFile = path.join(parent, 'base.tar');
    await mkdir(dir);
    try {
      await options.git(['archive', '--format=tar', '-o', tarFile, commit], {
        cwd: options.repoDir,
      });
      // Relative names and `cwd`: a drive letter in `-f` would read as a remote host in GNU tar.
      const r = await withTimeout(
        options.commands.run('tar', ['-xf', 'base.tar', '-C', path.basename(dir)], {
          env: minimalEnv(options.hostEnv),
          cwd: parent,
        }),
        STEP_TIMEOUT_MS,
        'tar',
      );
      if (r.code !== 0)
        throw new ProviderError('unsafe_state', `tar failed: ${r.stderr.trim().slice(0, 200)}`);
    } finally {
      await rm(tarFile, { force: true });
    }
  };
}

/**
 * `git apply` of the stored agent patch to an exported tree. Runs outside any repository with
 * no system or global git configuration. Paths outside the tree are refused by git itself.
 */
export function createPatchApplier(options: {
  commands: CommandRunnerPort;
  hostEnv: Readonly<Record<string, string>>;
}): (tree: string, patchFile: string) => Promise<void> {
  return async (tree, patchFile) => {
    const env = {
      ...minimalEnv(options.hostEnv),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: DEV_NULL,
      // git must not look for a repository above the exported tree.
      GIT_CEILING_DIRECTORIES: path.dirname(path.resolve(tree)),
    };
    for (const extra of [['--check'], []] as const) {
      const r = await withTimeout(
        options.commands.run(
          'git',
          [
            '-c',
            'core.hooksPath=' + DEV_NULL,
            '-c',
            'core.fsmonitor=false',
            'apply',
            '--binary',
            '--whitespace=nowarn',
            ...extra,
            patchFile,
          ],
          { env, cwd: tree },
        ),
        STEP_TIMEOUT_MS,
        'git apply',
      );
      if (r.code !== 0)
        throw new ProviderError(
          'unsafe_state',
          `the stored patch does not apply to the base commit: ${r.stderr.trim().slice(0, 200)}`,
        );
    }
  };
}
