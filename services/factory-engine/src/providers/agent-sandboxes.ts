import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type {
  Patch,
  SandboxCreateInput,
  SandboxHandle,
  SandboxSpec,
} from '@lathe/shared-contracts';
import { buildAgentSandboxSpec } from '../pipeline/build.js';
import type { BuildSandboxConfig, BuildSandboxProvider } from '../pipeline/build.js';
import type { PlannerSandboxProvider } from '../pipeline/plan.js';
import {
  DockerClient,
  ProviderError,
  labellingRunner,
  type CommandRunnerPort,
  assertRunId,
} from './docker.js';

/** What the provider needs from a `Worktree` (P4-03). `Worktree` satisfies it structurally. */
export interface AgentWorktreePort {
  readonly dir: string;
  collectPatch(): Promise<{ patch: Patch; treeHash: string }>;
  verifyReproducible(result: {
    patch: Patch;
    treeHash: string;
  }): Promise<{ matchesAgentTree: boolean }>;
  destroy(): Promise<void>;
}

/** The pieces `main.ts` builds from `integrations/kiro`. */
export interface AgentBackend {
  /** Worktree at the base commit holding only the target app and the foundation. */
  createWorktree(input: SandboxCreateInput): Promise<AgentWorktreePort>;
  /**
   * `DockerSandboxRunner.create` over the worktree (mounts and trusted git dir from
   * `worktreeSandboxResolvers`). Every docker call goes through `runner`, which adds the run labels.
   */
  startSandbox(args: {
    worktree: AgentWorktreePort;
    spec: SandboxSpec;
    input: SandboxCreateInput;
    runner: CommandRunnerPort;
  }): Promise<{ handle: SandboxHandle; dispose(): Promise<void> }>;
}

export interface AgentSandboxDeps {
  readonly backend: AgentBackend;
  readonly runner: CommandRunnerPort;
  readonly dockerEnv: Readonly<Record<string, string>>;
  /** Runs `git <args>` with `cwd`, through the safe-git runner. Used to apply the prior patch. */
  readonly git: (args: readonly string[], options: { cwd: string }) => Promise<string>;
  readonly baseCommit: SandboxCreateInput['baseCommit'];
  readonly sandboxConfig: BuildSandboxConfig;
  readonly dockerTimeoutMs?: number;
  readonly tempRoot?: string;
}

export interface AgentSandboxProviders {
  readonly planner: PlannerSandboxProvider;
  readonly build: BuildSandboxProvider;
  /** Containers of this run with role `agent` (the agent, and its egress proxy). */
  liveAgentSandboxes(runId: string): Promise<readonly string[]>;
}

/** Applies a cumulative patch to a fresh worktree. The patch file lives outside the worktree. */
async function applyPriorPatch(
  deps: AgentSandboxDeps,
  worktree: AgentWorktreePort,
  patch: Patch,
): Promise<void> {
  const dir = await mkdtemp(path.join(deps.tempRoot ?? tmpdir(), 'lathe-prior-'));
  try {
    const file = path.join(dir, 'prior.patch');
    await writeFile(file, patch.diff, 'utf8');
    const args = ['apply', '--binary', '--whitespace=nowarn'];
    await deps.git([...args, '--check', file], { cwd: worktree.dir });
    await deps.git([...args, file], { cwd: worktree.dir });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Real agent sandboxes (P5-08). Each `create` makes a worktree at the base commit, applies the
 * prior patch if any, starts the sandbox through the P4-02 runner (hardened, egress proxy,
 * `kiro-session` volume, no harness, no `.github`), and returns a handle whose `collectPatch` uses
 * the worktree (safe git, protected-path check, reproducibility proof) and whose `destroy`
 * removes the container, the worktree and everything carrying the run label.
 */
export function createAgentSandboxProviders(deps: AgentSandboxDeps): AgentSandboxProviders {
  const docker = new DockerClient(deps.runner, deps.dockerEnv, deps.dockerTimeoutMs);

  async function open(
    runId: string,
    spec: SandboxSpec,
    input: SandboxCreateInput,
    priorPatch: Patch | undefined,
  ): Promise<SandboxHandle> {
    assertRunId(runId);
    let worktree: AgentWorktreePort | undefined;
    let started: Awaited<ReturnType<AgentBackend['startSandbox']>> | undefined;

    /** Tries every step and reports the first failure. Safe to run more than once. */
    const cleanup = async (): Promise<void> => {
      const failures: unknown[] = [];
      const step = async (fn: (() => Promise<void>) | undefined): Promise<void> => {
        if (!fn) return;
        try {
          await fn();
        } catch (cause) {
          failures.push(cause);
        }
      };
      await step(started ? () => started?.handle.destroy() as Promise<void> : undefined);
      await step(started ? () => started?.dispose() as Promise<void> : undefined);
      await step(worktree ? () => worktree?.destroy() as Promise<void> : undefined);
      await step(() => docker.sweep(runId, 'agent'));
      if (failures.length > 0)
        throw new ProviderError('cleanup_incomplete', 'agent sandbox cleanup incomplete', {
          cause: failures[0],
        });
    };

    try {
      worktree = await deps.backend.createWorktree(input);
      if (priorPatch !== undefined && priorPatch.diff.length > 0)
        await applyPriorPatch(deps, worktree, priorPatch);
      const runner = labellingRunner(deps.runner, runId, 'agent', deps.dockerTimeoutMs);
      started = await deps.backend.startSandbox({ worktree, spec, input, runner });
    } catch (error) {
      await cleanup().catch(() => undefined); // the original error wins
      throw error;
    }

    const wt = worktree;
    let destroyed: Promise<void> | undefined;
    return {
      id: started.handle.id,
      spec: started.handle.spec,
      async collectPatch(): Promise<Patch> {
        const result = await wt.collectPatch();
        const proof = await wt.verifyReproducible(result);
        if (!proof.matchesAgentTree)
          throw new ProviderError(
            'patch_not_reproducible',
            'the patch does not rebuild the agent tree',
          );
        return result.patch;
      },
      destroy(): Promise<void> {
        destroyed ??= cleanup();
        return destroyed;
      },
    };
  }

  return {
    planner: {
      create: (runId, input) =>
        open(
          runId,
          buildAgentSandboxSpec(deps.sandboxConfig),
          { targetApp: input.targetApp, baseCommit: deps.baseCommit },
          undefined,
        ),
    },
    build: {
      create: (spec, context) =>
        open(
          context.runId,
          spec,
          { targetApp: context.targetApp, baseCommit: context.baseCommit },
          context.priorPatch,
        ),
    },
    liveAgentSandboxes: (runId) => docker.containersOf(runId, 'agent'),
  };
}
