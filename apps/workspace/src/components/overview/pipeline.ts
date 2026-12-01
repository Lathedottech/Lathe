import type { Run, RunState } from '@lathe/shared-contracts';

export const PIPELINE_STEPS = [
  { id: 'spec', label: 'Spec' },
  { id: 'plan', label: 'Plan' },
  { id: 'build', label: 'Build' },
  { id: 'verify', label: 'Verify' },
  { id: 'repair', label: 'Repair' },
  { id: 'deliver', label: 'Deliver' },
] as const;
export type PipelineStepId = (typeof PIPELINE_STEPS)[number]['id'];

/** The step a run state belongs to, or `null` when the run ended without one (failed, cancelled). */
export function stepOfState(state: RunState): PipelineStepId | null {
  switch (state) {
    case 'DEFINED':
      return 'spec';
    case 'PLANNED':
      return 'plan';
    case 'BUILDING':
      return 'build';
    case 'VERIFYING':
      return 'verify';
    case 'REPAIRING':
      return 'repair';
    case 'AWAITING_APPROVAL':
    case 'DELIVERED':
      return 'deliver';
    case 'FAILED':
    case 'CANCELLED':
      return null;
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

/** The run with the latest `updatedAt` (ties keep the first). `undefined` for no runs. */
export function latestRun(runs: readonly Run[]): Run | undefined {
  return runs.reduce<Run | undefined>(
    (best, r) =>
      best === undefined || Date.parse(r.updatedAt) > Date.parse(best.updatedAt) ? r : best,
    undefined,
  );
}

/** Runs newest first, by `updatedAt`. */
export function newestFirst(runs: readonly Run[]): readonly Run[] {
  return [...runs].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/** The ghost's line for the Workspace screen, from real counts only. */
export function overviewGhostLine(
  o: {
    readonly activeProjects: number;
    readonly runningRuns: number;
    readonly pendingApprovals: number;
  } | null,
): string {
  if (o === null) return 'I cannot see the factory right now. Reload in a moment.';
  if (o.pendingApprovals > 0)
    return `${String(o.pendingApprovals)} ${o.pendingApprovals === 1 ? 'approval is' : 'approvals are'} waiting for you. Open Factory Runs.`;
  if (o.runningRuns > 0)
    return `${String(o.runningRuns)} ${o.runningRuns === 1 ? 'run is' : 'runs are'} in progress. Open Factory Runs to watch.`;
  if (o.activeProjects === 0)
    return 'Nothing to haunt yet. Create a project, then submit a specification.';
  return 'Nothing to haunt yet. Submit a specification.';
}
