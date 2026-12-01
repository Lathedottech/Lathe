import {
  GATE_ORDER,
  RunEvent,
  type GateId,
  type GateResult,
  type RunState,
} from '@lathe/shared-contracts';

/**
 * RECORDED-EVENT FIXTURE (P9-05). Scripted events shaped like the C4 `RunEvent`, used only by
 * unit tests. It is not an Engine run and no test may present it as one. Every event is parsed
 * with the real `RunEvent` schema, so this fixture cannot drift from the contract.
 */
export const FIXTURE_RUN_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_RUN_ID = '99999999-9999-4999-8999-999999999999';

export type Scenario = 'clean' | 'repaired' | 'unrepaired';

const AT = '2026-12-01T10:00:00.000Z';

export function fixtureGates(failing: GateId | null): GateResult[] {
  let stopped = false;
  return GATE_ORDER.map((gate): GateResult => {
    if (stopped)
      return {
        gate,
        status: 'not_run',
        durationMs: 0,
        summary: 'Not run: an earlier gate did not pass.',
        findings: [],
        artifacts: [],
      };
    if (gate === failing) {
      stopped = true;
      return {
        gate,
        status: 'failed',
        durationMs: 1900,
        summary: 'Cross-tenant read detected.',
        findings: [
          {
            ruleId: 'tenant-isolation/cross-org-read',
            message: 'Org B could read 3 tickets that belong to Org A.',
            severity: 'critical',
            path: 'apps/support-desk/src/tickets/list.ts',
            line: 42,
          },
        ],
        artifacts: [],
      };
    }
    return {
      gate,
      status: 'passed',
      durationMs: 300,
      summary: 'Passed.',
      findings: [],
      artifacts: [],
    };
  });
}

type Step = Record<string, unknown> & { type: string };

/**
 * The events of one scripted run.
 * `clean`: all gates pass. `repaired`: tenant-isolation fails once, one repair, then all pass.
 * `unrepaired`: it fails after every repair, so the run ends FAILED after 3 repairs.
 */
export function fixtureEvents(scenario: Scenario, runId: string = FIXTURE_RUN_ID): RunEvent[] {
  const steps: Step[] = [];
  const state = (from: RunState | null, to: RunState) =>
    steps.push({ type: 'state_changed', from, to });
  let agentSeq = 0;
  const agent = (event: Record<string, unknown>) =>
    steps.push({
      type: 'agent_event',
      event: { sessionId: 'fixture-session', at: AT, ...event, seq: agentSeq++ },
    });
  const work = (id: string, text: string) => {
    agent({ type: 'agent_message_chunk', text });
    agent({
      type: 'tool_call',
      toolCallId: id,
      title: 'Edit a file',
      status: 'in_progress',
      input: {},
    });
    agent({ type: 'tool_call_update', toolCallId: id, status: 'completed' });
    agent({ type: 'turn_end', stopReason: 'end_turn' });
  };

  state(null, 'DEFINED');
  state('DEFINED', 'PLANNED');
  state('PLANNED', 'BUILDING');
  work('b1', 'Adding the article routes.');
  if (scenario !== 'clean')
    steps.push({ type: 'fault_injected', name: 'drop-tenant-filter', label: 'injected by Lathe' });
  state('BUILDING', 'VERIFYING');
  for (let attempt = 0; ; attempt++) {
    const fails = scenario !== 'clean' && (scenario === 'unrepaired' || attempt === 0);
    for (const result of fixtureGates(fails ? 'tenant-isolation' : null))
      steps.push({ type: 'gate_result', attempt, result });
    if (!fails) {
      state('VERIFYING', 'AWAITING_APPROVAL');
      break;
    }
    if (attempt === 3) {
      state('VERIFYING', 'FAILED');
      break;
    }
    state('VERIFYING', 'REPAIRING');
    work(`r${String(attempt + 1)}`, 'Restoring the org filter.');
    state('REPAIRING', 'VERIFYING');
  }
  return steps.map((step, seq) => RunEvent.parse({ runId, seq, at: AT, ...step }));
}

/** The events up to and including the `nth` (1-based) change into state `to`. */
export function upToState(events: readonly RunEvent[], to: RunState, nth = 1): RunEvent[] {
  let seen = 0;
  const i = events.findIndex((e) => {
    if (e.type !== 'state_changed' || e.to !== to) return false;
    seen += 1;
    return seen === nth;
  });
  if (i === -1) throw new Error(`fixture never enters ${to} ${String(nth)} time(s)`);
  return events.slice(0, i + 1);
}

/** The events up to and including the result of `gate` in verification `attempt`. */
export function upToGate(events: readonly RunEvent[], attempt: number, gate: GateId): RunEvent[] {
  const i = events.findIndex(
    (e) => e.type === 'gate_result' && e.attempt === attempt && e.result.gate === gate,
  );
  if (i === -1) throw new Error(`fixture has no ${gate} result in attempt ${String(attempt)}`);
  return events.slice(0, i + 1);
}
