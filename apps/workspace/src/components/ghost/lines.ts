import { FAULT_LABEL, type GateId, type GateStatus } from '@lathe/shared-contracts';
import { attemptStatus, type RunView } from '../../lib/run-view';

/** What the ghost says when the tenant-isolation gate catches an injected fault. */
export const BOO_LINE =
  "Boo. Org B could read Org A's tickets. The tenant-isolation gate caught it.";

export interface BooInput {
  readonly gates: readonly { readonly gate: GateId; readonly status: GateStatus }[];
  /** The demo fault of the run or report, or `null` when none was injected. */
  readonly faultInjected: boolean;
}

/**
 * The "caught" reaction needs two real facts: the tenant-isolation gate failed, and the run
 * carries an injected fault. Without both, the ghost does not claim a catch.
 */
export function isFaultCaught({ gates, faultInjected }: BooInput): boolean {
  return (
    faultInjected &&
    gates.some(
      (g) => g.gate === 'tenant-isolation' && (g.status === 'failed' || g.status === 'error'),
    )
  );
}

export const BOO_LABEL = FAULT_LABEL;

/** One line for the run screen, chosen from the real run state. */
export function runGhostLine(view: RunView): { readonly line: string; readonly boo: boolean } {
  const faultInjected = view.fault !== null;
  if (view.attempts.some((a) => isFaultCaught({ gates: a.gates, faultInjected }))) {
    const latest = view.attempts.at(-1);
    const repaired = latest !== undefined && attemptStatus(latest) === 'passed';
    return repaired
      ? { line: 'Caught, repaired, and re-verified in a fresh verifier. Nicely done.', boo: false }
      : { line: BOO_LINE, boo: true };
  }
  switch (view.state) {
    case null:
      return { line: 'Waiting for the first update from the Engine.', boo: false };
    case 'DEFINED':
      return { line: 'This run is defined. The plan comes next, and you approve it.', boo: false };
    case 'PLANNED':
      return {
        line: 'Planned. The builder agent starts when the Engine hands it the plan.',
        boo: false,
      };
    case 'BUILDING':
      return { line: 'The builder agent is writing code in a sandbox. Sit tight.', boo: false };
    case 'VERIFYING':
      return {
        line: 'A fresh verifier is running the gates. The agent does not get to grade itself.',
        boo: false,
      };
    case 'REPAIRING':
      return {
        line: 'A gate failed. The repair agent works from the failure evidence.',
        boo: false,
      };
    case 'AWAITING_APPROVAL':
      return {
        line: 'Every gate passed. Read the evidence, then approve the delivery.',
        boo: false,
      };
    case 'DELIVERED':
      return { line: 'Delivered as a draft pull request. Merging is your call.', boo: false };
    case 'FAILED':
      return { line: 'The run failed. The failing gate below says why.', boo: false };
    case 'CANCELLED':
      return {
        line: 'Cancelled. Start a new run from the project when you are ready.',
        boo: false,
      };
    default: {
      const exhaustive: never = view.state;
      return exhaustive;
    }
  }
}
