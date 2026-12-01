import {
  GATE_ORDER,
  type Delivery,
  type FaultName,
  type GateId,
  type GateResult,
  type RunEvent,
  type RunState,
} from '@lathe/shared-contracts';

/**
 * View model of one factory run (P9-05), built only from the Engine's event stream (C4
 * `streamRunEvents`). Pure functions, no I/O, no clock. Nothing here invents a state: a stage
 * is `done`, `active` or `failed` only because a real state change or gate result says so.
 */

/** C4 `Run.repairAttempts` allows 0 to 3 (task P5-04). */
export const REPAIR_LIMIT = 3;

/** Run states after which the Engine ends the stream (`TERMINAL_STATES` of the state machine). */
const TERMINAL: readonly RunState[] = ['DELIVERED', 'FAILED', 'CANCELLED'];

export function isTerminalState(state: RunState | null): boolean {
  return state !== null && TERMINAL.includes(state);
}

export type AgentPhase = 'plan' | 'build' | 'repair' | 'other';

export interface AgentLine {
  readonly phase: AgentPhase;
  readonly kind: 'message' | 'tool' | 'turn' | 'notice';
  /** Untrusted agent output. Always rendered as text. */
  readonly text: string;
}

export interface GateAttempt {
  /** 0 is the first verification, 1 to 3 follow a repair. */
  readonly attempt: number;
  readonly gates: readonly GateResult[];
}

export interface RunView {
  readonly runId: string;
  /** `seq` of the last applied event, -1 before the first. */
  readonly lastSeq: number;
  readonly state: RunState | null;
  readonly history: readonly RunState[];
  /** Times the run entered REPAIRING. */
  readonly repairs: number;
  readonly attempts: readonly GateAttempt[];
  readonly agent: readonly AgentLine[];
  readonly fault: { readonly name: FaultName; readonly label: string } | null;
  readonly delivery: Delivery | null;
}

export function emptyRunView(runId: string): RunView {
  return {
    runId,
    lastSeq: -1,
    state: null,
    history: [],
    repairs: 0,
    attempts: [],
    agent: [],
    fault: null,
    delivery: null,
  };
}

export type ApplyOutcome = 'applied' | 'duplicate' | 'gap' | 'foreign';

export interface ApplyResult {
  readonly view: RunView;
  readonly outcome: ApplyOutcome;
}

const MAX_AGENT_LINES = 2_000;

function phaseOf(state: RunState | null): AgentPhase {
  switch (state) {
    case 'DEFINED':
      return 'plan';
    case 'BUILDING':
      return 'build';
    case 'REPAIRING':
      return 'repair';
    default:
      return 'other';
  }
}

function pushLine(lines: readonly AgentLine[], line: AgentLine): readonly AgentLine[] {
  const last = lines.at(-1);
  // Streamed message chunks of one phase are one message.
  if (line.kind === 'message' && last?.kind === 'message' && last.phase === line.phase) {
    return [...lines.slice(0, -1), { ...last, text: last.text + line.text }];
  }
  const next = [...lines, line];
  return next.length > MAX_AGENT_LINES ? next.slice(next.length - MAX_AGENT_LINES) : next;
}

function withGate(attempts: readonly GateAttempt[], attempt: number, result: GateResult) {
  const found = attempts.find((a) => a.attempt === attempt);
  const gates = [...(found?.gates ?? []).filter((g) => g.gate !== result.gate), result].sort(
    (a, b) => GATE_ORDER.indexOf(a.gate) - GATE_ORDER.indexOf(b.gate),
  );
  return [...attempts.filter((a) => a.attempt !== attempt), { attempt, gates }].sort(
    (a, b) => a.attempt - b.attempt,
  );
}

/**
 * Applies one event. The stream is contiguous: after `lastSeq` the next event has `lastSeq + 1`.
 * A repeated event (reconnect replay) is `duplicate` and changes nothing. A skipped number is a
 * `gap`: the caller must reconnect from `lastSeq` and not show a timeline with holes. If the
 * Engine really has holes, the caller retries once with `allowGap`. An event of another run is
 * `foreign` and ignored.
 */
export function applyEvent(
  view: RunView,
  event: RunEvent,
  options: { readonly allowGap?: boolean } = {},
): ApplyResult {
  if (event.runId !== view.runId) return { view, outcome: 'foreign' };
  if (event.seq <= view.lastSeq) return { view, outcome: 'duplicate' };
  if (event.seq > view.lastSeq + 1 && options.allowGap !== true) return { view, outcome: 'gap' };

  const base: RunView = { ...view, lastSeq: event.seq };
  switch (event.type) {
    case 'state_changed':
      return {
        outcome: 'applied',
        view: {
          ...base,
          state: event.to,
          history: [...view.history, event.to],
          repairs: event.to === 'REPAIRING' ? view.repairs + 1 : view.repairs,
        },
      };
    case 'gate_result':
      return {
        outcome: 'applied',
        view: { ...base, attempts: withGate(view.attempts, event.attempt, event.result) },
      };
    case 'fault_injected':
      return {
        outcome: 'applied',
        view: { ...base, fault: { name: event.name, label: event.label } },
      };
    case 'delivery_updated':
      return { outcome: 'applied', view: { ...base, delivery: event.delivery } };
    case 'agent_event': {
      const phase = phaseOf(view.state);
      const e = event.event;
      let line: AgentLine | null;
      switch (e.type) {
        case 'agent_message_chunk':
          line = { phase, kind: 'message', text: e.text };
          break;
        case 'tool_call':
          line = { phase, kind: 'tool', text: `tool: ${e.title} (${e.status})` };
          break;
        case 'tool_call_update':
          line = { phase, kind: 'tool', text: `tool ${e.toolCallId}: ${e.status}` };
          break;
        case 'turn_end':
          line = { phase, kind: 'turn', text: `turn ended: ${e.stopReason}` };
          break;
        case 'permission_request':
          line = {
            phase,
            kind: 'notice',
            text: `permission ${e.decision}: ${e.title} (${e.reason})`,
          };
          break;
        case 'adapter_error':
          line = { phase, kind: 'notice', text: `adapter error ${e.code}: ${e.message}` };
          break;
        default: {
          const exhaustive: never = e;
          return exhaustive;
        }
      }
      return { outcome: 'applied', view: { ...base, agent: pushLine(view.agent, line) } };
    }
    // Evidence and approvals are shown by the verification and delivery screens (P9-06).
    case 'evidence_appended':
    case 'approval_recorded':
      return { outcome: 'applied', view: base };
    default: {
      const exhaustive: never = event;
      return exhaustive;
    }
  }
}

/** The agent working now, from the run state. `null` when no agent is expected to be working. */
export function activeAgent(state: RunState | null): 'planner' | 'builder' | 'repair' | null {
  switch (state) {
    case 'DEFINED':
      return 'planner';
    case 'BUILDING':
      return 'builder';
    case 'REPAIRING':
      return 'repair';
    default:
      return null;
  }
}

export type AttemptStatus = 'running' | 'passed' | 'failed' | 'error';

/** Outcome of one verification attempt from its gate results. `running` until every gate reported. */
export function attemptStatus(attempt: GateAttempt): AttemptStatus {
  if (attempt.gates.some((g) => g.status === 'error')) return 'error';
  if (attempt.gates.some((g) => g.status === 'failed')) return 'failed';
  const reported = new Set<GateId>(attempt.gates.map((g) => g.gate));
  const complete = GATE_ORDER.every((id) => reported.has(id));
  return complete && attempt.gates.every((g) => g.status === 'passed') ? 'passed' : 'running';
}

export type StageId = 'spec' | 'plan' | 'build' | 'verify' | 'repair' | 'verify-again' | 'draft-pr';
export type StageStatus = 'done' | 'active' | 'pending' | 'failed' | 'skipped';

export interface Stage {
  readonly id: StageId;
  readonly label: string;
  readonly status: StageStatus;
  /** One sentence that says what the status means. */
  readonly detail: string;
}

/**
 * The timeline: Spec, Plan, Build, Verify, Repair, Verify again, Draft PR.
 * Every status follows from the run's state history and gate results.
 */
export function stagesOf(view: RunView): readonly Stage[] {
  const seen = (s: RunState) => view.history.includes(s);
  const state = view.state;
  const first = view.attempts.find((a) => a.attempt === 0);
  const firstStatus = first ? attemptStatus(first) : 'running';
  const last = view.attempts.at(-1);
  const lastStatus = last ? attemptStatus(last) : 'running';
  const verified = state === 'AWAITING_APPROVAL' || state === 'DELIVERED';
  const failedRun = state === 'FAILED';
  const cancelled = state === 'CANCELLED';
  const stages: Stage[] = [];

  stages.push({
    id: 'spec',
    label: 'Spec',
    status: 'done',
    detail: 'The run started from an approved specification.',
  });

  stages.push(
    state === 'DEFINED'
      ? { id: 'plan', label: 'Plan', status: 'active', detail: 'The planner is drafting the plan.' }
      : seen('PLANNED')
        ? { id: 'plan', label: 'Plan', status: 'done', detail: 'A plan is in place.' }
        : { id: 'plan', label: 'Plan', status: 'pending', detail: 'Waiting for the plan.' },
  );

  stages.push(
    state === 'BUILDING'
      ? {
          id: 'build',
          label: 'Build',
          status: 'active',
          detail: 'The builder is writing the patch.',
        }
      : seen('VERIFYING') || verified
        ? { id: 'build', label: 'Build', status: 'done', detail: 'The builder produced a patch.' }
        : failedRun && seen('BUILDING')
          ? { id: 'build', label: 'Build', status: 'failed', detail: 'The build did not finish.' }
          : { id: 'build', label: 'Build', status: 'pending', detail: 'Not started.' },
  );

  const verifyActive = state === 'VERIFYING' && view.repairs === 0;
  stages.push(
    firstStatus === 'failed' || firstStatus === 'error'
      ? {
          id: 'verify',
          label: 'Verify',
          status: 'failed',
          detail:
            firstStatus === 'error'
              ? 'A gate could not run.'
              : 'A gate found a problem in the first check.',
        }
      : verifyActive
        ? {
            id: 'verify',
            label: 'Verify',
            status: 'active',
            detail: 'Independent gates are running.',
          }
        : firstStatus === 'passed'
          ? { id: 'verify', label: 'Verify', status: 'done', detail: 'Every gate passed.' }
          : { id: 'verify', label: 'Verify', status: 'pending', detail: 'Not started.' },
  );

  const repairText = `Repair attempt ${String(view.repairs)} of ${String(REPAIR_LIMIT)}.`;
  stages.push(
    state === 'REPAIRING'
      ? { id: 'repair', label: 'Repair', status: 'active', detail: repairText }
      : view.repairs > 0
        ? failedRun
          ? {
              id: 'repair',
              label: 'Repair',
              status: 'failed',
              detail: `${String(view.repairs)} of ${String(REPAIR_LIMIT)} attempts used, still failing.`,
            }
          : {
              id: 'repair',
              label: 'Repair',
              status: 'done',
              detail: `${String(view.repairs)} of ${String(REPAIR_LIMIT)} attempts used.`,
            }
        : verified
          ? { id: 'repair', label: 'Repair', status: 'skipped', detail: 'No repair was needed.' }
          : { id: 'repair', label: 'Repair', status: 'pending', detail: 'Only if a gate fails.' },
  );

  const againActive = state === 'VERIFYING' && view.repairs > 0;
  stages.push(
    againActive
      ? {
          id: 'verify-again',
          label: 'Verify again',
          status: 'active',
          detail: 'Fresh gates are running on the repaired patch.',
        }
      : view.repairs > 0 && lastStatus === 'passed'
        ? {
            id: 'verify-again',
            label: 'Verify again',
            status: 'done',
            detail: 'Every gate passed after the repair.',
          }
        : view.repairs > 0 &&
            (lastStatus === 'failed' || lastStatus === 'error') &&
            last?.attempt !== 0
          ? {
              id: 'verify-again',
              label: 'Verify again',
              status: 'failed',
              detail: 'A gate still fails after the repair.',
            }
          : verified && view.repairs === 0
            ? {
                id: 'verify-again',
                label: 'Verify again',
                status: 'skipped',
                detail: 'Not needed: the first check passed.',
              }
            : {
                id: 'verify-again',
                label: 'Verify again',
                status: 'pending',
                detail: 'Only after a repair.',
              },
  );

  const pr = view.delivery;
  stages.push(
    state === 'DELIVERED'
      ? {
          id: 'draft-pr',
          label: 'Draft PR',
          status: 'done',
          detail: pr?.prNumber
            ? `Draft pull request #${String(pr.prNumber)} opened.`
            : 'Delivered.',
        }
      : state === 'AWAITING_APPROVAL'
        ? {
            id: 'draft-pr',
            label: 'Draft PR',
            status: 'active',
            detail: pr?.prNumber
              ? `Draft pull request #${String(pr.prNumber)} is open.`
              : 'Verified. Waiting for the delivery approval.',
          }
        : {
            id: 'draft-pr',
            label: 'Draft PR',
            status: 'pending',
            detail: 'After verification and approval.',
          },
  );

  // A run that ended without delivery never reaches the stages still waiting.
  if (failedRun || cancelled) {
    return stages.map((s) =>
      s.status === 'pending' || s.status === 'active'
        ? { ...s, status: 'skipped', detail: cancelled ? 'The run was cancelled.' : 'Not reached.' }
        : s,
    );
  }
  return stages;
}

/** The agent log as plain text, one line per entry, prefixed with its phase. */
export function agentLogText(view: RunView): string {
  return view.agent.map((l) => `[${l.phase}] ${l.text}`).join('\n');
}
