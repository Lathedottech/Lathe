import type { RunState } from '@lathe/shared-contracts';

/**
 * View rules of the Workspace dashboard (`/overview`). Pure functions, no I/O, no clock.
 * Everything shown comes from the Engine (`GET /v1/overview`, `GET /v1/projects`); these
 * functions only decide how to show it.
 */

/** Case-insensitive match of a label against the command palette query. */
export function filterItems<T extends { readonly label: string }>(
  items: readonly T[],
  query: string,
): readonly T[] {
  const q = query.trim().toLowerCase();
  if (q === '') return items;
  return items.filter((i) => i.label.toLowerCase().includes(q));
}

/** Value of a count-up animation after `elapsedMs` of `durationMs`, eased, clamped to [0, target]. */
export function countUpValue(target: number, elapsedMs: number, durationMs: number): number {
  const progress = Math.min(1, Math.max(0, elapsedMs / durationMs));
  const eased = 1 - (1 - progress) ** 3;
  return Math.round(target * eased);
}

export type StepState = 'done' | 'current' | 'pending' | 'failed';

export interface PipelineStep {
  readonly id: 'spec' | 'build' | 'verify' | 'deliver';
  readonly label: string;
  readonly detail: string;
  readonly state: StepState;
}

const STEPS = [
  { id: 'spec', label: 'Spec', detail: 'Requirements and plan' },
  { id: 'build', label: 'Build', detail: 'Agent writes the change' },
  { id: 'verify', label: 'Verify', detail: 'Gates in a fresh container' },
  { id: 'deliver', label: 'Deliver', detail: 'Draft pull request' },
] as const;

/** How far a run state has reached, as an index into the four steps, and whether it stopped. */
function reach(state: RunState): { index: number; stopped: 'failed' | 'cancelled' | null } {
  switch (state) {
    case 'DEFINED':
    case 'PLANNED':
      return { index: 0, stopped: null };
    case 'BUILDING':
      return { index: 1, stopped: null };
    case 'VERIFYING':
    case 'REPAIRING':
      return { index: 2, stopped: null };
    case 'AWAITING_APPROVAL':
      return { index: 3, stopped: null };
    case 'DELIVERED':
      return { index: 4, stopped: null };
    case 'FAILED':
      return { index: -1, stopped: 'failed' };
    case 'CANCELLED':
      return { index: -1, stopped: 'cancelled' };
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

/**
 * The four pipeline steps for one run's state. `null` (no run yet) gives four pending steps.
 * A failed or cancelled run does not say which step it stopped at, so its steps are shown as
 * pending and the caller shows the outcome next to them. Nothing is marked done that the state
 * does not prove.
 */
export function pipelineFor(state: RunState | null): readonly PipelineStep[] {
  const r = state === null ? { index: -1, stopped: null } : reach(state);
  return STEPS.map((s, i) => ({
    ...s,
    state: r.index > i ? 'done' : r.index === i ? 'current' : 'pending',
  }));
}

const STATE_LABEL: Readonly<Record<RunState, string>> = {
  DEFINED: 'Run defined',
  PLANNED: 'Plan ready',
  BUILDING: 'Building',
  VERIFYING: 'Verifying',
  REPAIRING: 'Repairing',
  AWAITING_APPROVAL: 'Waiting for approval',
  DELIVERED: 'Delivered',
  FAILED: 'Run failed',
  CANCELLED: 'Run cancelled',
};

export function runTitle(state: RunState): string {
  return STATE_LABEL[state];
}

/** The app a project builds into, as a display name. Unknown apps keep their folder name. */
export function appName(targetApp: string): string {
  if (targetApp === 'support-desk') return 'Support Desk';
  if (targetApp === 'team-operations') return 'Team Operations';
  return targetApp;
}
