import { RunEvent, type GateResult } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';
import {
  activeAgent,
  agentLogText,
  applyEvent,
  attemptStatus,
  emptyRunView,
  isTerminalState,
  stagesOf,
  type RunView,
} from './run-view';
import {
  FIXTURE_RUN_ID,
  OTHER_RUN_ID,
  fixtureEvents,
  fixtureGates,
  upToGate,
  upToState,
} from './run-view.fixtures';

// Every event below comes from run-view.fixtures.ts: a RECORDED-EVENT FIXTURE, not an Engine run.

function replay(events: readonly RunEvent[]): RunView {
  return events.reduce((view, e) => {
    const r = applyEvent(view, e);
    if (r.outcome !== 'applied') throw new Error(`event ${String(e.seq)} was ${r.outcome}`);
    return r.view;
  }, emptyRunView(FIXTURE_RUN_ID));
}

const statusOf = (view: RunView) => Object.fromEntries(stagesOf(view).map((s) => [s.id, s.status]));

describe('applyEvent', () => {
  it('applies a contiguous stream and tracks the last seq', () => {
    const events = fixtureEvents('repaired');
    const view = replay(events);
    expect(view.lastSeq).toBe(events.length - 1);
    expect(view.state).toBe('AWAITING_APPROVAL');
  });

  it('ignores an event it already applied and returns the same view', () => {
    const events = fixtureEvents('repaired');
    const view = replay(events.slice(0, 5));
    const again = applyEvent(view, events[3] as RunEvent);
    expect(again.outcome).toBe('duplicate');
    expect(again.view).toBe(view);
  });

  it('is idempotent: replaying the whole stream again changes nothing', () => {
    const events = fixtureEvents('unrepaired');
    let view = replay(events);
    const before = JSON.stringify(view);
    for (const e of events) view = applyEvent(view, e).view;
    expect(JSON.stringify(view)).toBe(before);
  });

  it('reports a skipped event as a gap and does not apply it', () => {
    const events = fixtureEvents('repaired');
    const view = replay(events.slice(0, 3));
    const r = applyEvent(view, events[5] as RunEvent);
    expect(r.outcome).toBe('gap');
    expect(r.view).toBe(view);
  });

  it('accepts a gap only when the caller allows it', () => {
    const events = fixtureEvents('repaired');
    const view = replay(events.slice(0, 3));
    const r = applyEvent(view, events[5] as RunEvent, { allowGap: true });
    expect(r.outcome).toBe('applied');
    expect(r.view.lastSeq).toBe(5);
  });

  it('ignores an event of another run', () => {
    const foreign = fixtureEvents('clean', OTHER_RUN_ID)[0] as RunEvent;
    const view = emptyRunView(FIXTURE_RUN_ID);
    const r = applyEvent(view, foreign);
    expect(r.outcome).toBe('foreign');
    expect(r.view).toBe(view);
  });

  it('counts each entry into REPAIRING', () => {
    expect(replay(fixtureEvents('clean')).repairs).toBe(0);
    expect(replay(fixtureEvents('repaired')).repairs).toBe(1);
    expect(replay(fixtureEvents('unrepaired')).repairs).toBe(3);
  });

  it('records the injected fault with the label the Engine sent', () => {
    expect(replay(fixtureEvents('clean')).fault).toBeNull();
    expect(replay(fixtureEvents('repaired')).fault).toEqual({
      name: 'drop-tenant-filter',
      label: 'injected by Lathe',
    });
  });

  it('groups gate results by attempt, in gate order', () => {
    const view = replay(fixtureEvents('repaired'));
    expect(view.attempts.map((a) => a.attempt)).toEqual([0, 1]);
    expect(view.attempts[0]?.gates.map((g) => g.status)).toEqual([
      'passed',
      'passed',
      'passed',
      'failed',
      'not_run',
      'not_run',
      'not_run',
    ]);
    expect(view.attempts[1]?.gates.every((g) => g.status === 'passed')).toBe(true);
  });
});

describe('attemptStatus', () => {
  const attempt = (gates: GateResult[]) => ({ attempt: 0, gates });

  it('is running until every gate has reported', () => {
    expect(attemptStatus(attempt(fixtureGates(null).slice(0, 3)))).toBe('running');
  });

  it('is passed only when all seven gates passed', () => {
    expect(attemptStatus(attempt(fixtureGates(null)))).toBe('passed');
  });

  it('is failed as soon as one gate failed, before the rest report', () => {
    expect(attemptStatus(attempt(fixtureGates('tenant-isolation').slice(0, 4)))).toBe('failed');
  });

  it('is error when a gate could not run, ahead of failed', () => {
    const gates = fixtureGates('tenant-isolation').map((g) =>
      g.gate === 'static' ? { ...g, status: 'error' as const } : g,
    );
    expect(attemptStatus(attempt(gates))).toBe('error');
  });
});

describe('stagesOf', () => {
  it('shows a plan in progress right after the run is defined', () => {
    const view = replay(fixtureEvents('clean').slice(0, 1));
    expect(statusOf(view)).toMatchObject({ spec: 'done', plan: 'active', build: 'pending' });
  });

  it('shows the build active while the builder works', () => {
    const view = replay(upToState(fixtureEvents('clean'), 'BUILDING'));
    expect(statusOf(view)).toMatchObject({ plan: 'done', build: 'active', verify: 'pending' });
    expect(activeAgent(view.state)).toBe('builder');
  });

  it('shows verify active while gates run and none has failed', () => {
    const view = replay(upToGate(fixtureEvents('clean'), 0, 'static'));
    expect(statusOf(view)).toMatchObject({ build: 'done', verify: 'active' });
  });

  it('marks verify failed as soon as a gate fails, before the repair starts', () => {
    const view = replay(upToGate(fixtureEvents('repaired'), 0, 'tenant-isolation'));
    expect(view.state).toBe('VERIFYING');
    expect(statusOf(view)).toMatchObject({ verify: 'failed', repair: 'pending' });
  });

  it('shows the repair active with its attempt count', () => {
    const view = replay(upToState(fixtureEvents('repaired'), 'REPAIRING'));
    const repair = stagesOf(view).find((s) => s.id === 'repair');
    expect(repair).toMatchObject({ status: 'active', detail: 'Repair attempt 1 of 3.' });
    expect(activeAgent(view.state)).toBe('repair');
  });

  it('shows verify again active after the repair', () => {
    const view = replay(upToState(fixtureEvents('repaired'), 'VERIFYING', 2));
    expect(statusOf(view)).toMatchObject({
      verify: 'failed',
      repair: 'done',
      'verify-again': 'active',
    });
  });

  it('shows every stage done once a repaired run is verified', () => {
    const view = replay(fixtureEvents('repaired'));
    expect(statusOf(view)).toEqual({
      spec: 'done',
      plan: 'done',
      build: 'done',
      verify: 'failed',
      repair: 'done',
      'verify-again': 'done',
      'draft-pr': 'active',
    });
    expect(stagesOf(view).find((s) => s.id === 'draft-pr')?.detail).toMatch(/delivery approval/);
  });

  it('skips repair and verify again when the first check passes', () => {
    const view = replay(fixtureEvents('clean'));
    expect(statusOf(view)).toMatchObject({
      verify: 'done',
      repair: 'skipped',
      'verify-again': 'skipped',
    });
  });

  it('shows a run that exhausted its repairs as failed, with the real counts', () => {
    const view = replay(fixtureEvents('unrepaired'));
    expect(view.state).toBe('FAILED');
    const stages = stagesOf(view);
    expect(stages.find((s) => s.id === 'repair')).toMatchObject({
      status: 'failed',
      detail: '3 of 3 attempts used, still failing.',
    });
    expect(stages.find((s) => s.id === 'verify-again')?.status).toBe('failed');
    expect(stages.find((s) => s.id === 'draft-pr')?.status).toBe('skipped');
  });

  it('never calls a stage done that no event reached', () => {
    // A cancelled run stops where it was. Later stages are skipped, not done.
    const events = upToState(fixtureEvents('clean'), 'BUILDING');
    const cancelled = applyEvent(
      replay(events),
      RunEvent.parse({
        runId: FIXTURE_RUN_ID,
        seq: events.length,
        at: '2026-12-01T10:00:00.000Z',
        type: 'state_changed',
        from: 'BUILDING',
        to: 'CANCELLED',
      }),
    ).view;
    const s = statusOf(cancelled);
    expect(s).toMatchObject({ build: 'skipped', verify: 'skipped', 'draft-pr': 'skipped' });
    expect(Object.values(s)).not.toContain('active');
    expect(stagesOf(cancelled).find((x) => x.id === 'build')?.detail).toBe(
      'The run was cancelled.',
    );
  });
});

describe('agent log', () => {
  it('joins streamed chunks of one phase into one message', () => {
    const chunk = (seq: number, text: string) =>
      RunEvent.parse({
        runId: FIXTURE_RUN_ID,
        seq,
        at: '2026-12-01T10:00:00.000Z',
        type: 'agent_event',
        event: {
          type: 'agent_message_chunk',
          sessionId: 's',
          seq: seq,
          at: '2026-12-01T10:00:00.000Z',
          text,
        },
      });
    const view = [chunk(0, 'Hello, '), chunk(1, 'world')].reduce(
      (v, e) => applyEvent(v, e).view,
      emptyRunView(FIXTURE_RUN_ID),
    );
    expect(view.agent).toHaveLength(1);
    expect(agentLogText(view)).toBe('[other] Hello, world');
  });

  it('keeps untrusted text verbatim, as text', () => {
    const hostile = '<img src=x onerror=alert(1)> </pre><script>alert(2)</script>';
    const event = RunEvent.parse({
      runId: FIXTURE_RUN_ID,
      seq: 0,
      at: '2026-12-01T10:00:00.000Z',
      type: 'agent_event',
      event: {
        type: 'agent_message_chunk',
        sessionId: 's',
        seq: 0,
        at: '2026-12-01T10:00:00.000Z',
        text: hostile,
      },
    });
    const view = applyEvent(emptyRunView(FIXTURE_RUN_ID), event).view;
    expect(agentLogText(view)).toBe(`[other] ${hostile}`);
  });

  it('labels each line with the phase it happened in', () => {
    const view = replay(fixtureEvents('repaired'));
    const phases = new Set(view.agent.map((l) => l.phase));
    expect(phases).toEqual(new Set(['build', 'repair']));
  });
});

describe('terminal states', () => {
  it('are exactly the ones after which the Engine ends the stream', () => {
    expect(['DELIVERED', 'FAILED', 'CANCELLED'].every((s) => isTerminalState(s as never))).toBe(
      true,
    );
    expect(isTerminalState('AWAITING_APPROVAL')).toBe(false);
    expect(isTerminalState('VERIFYING')).toBe(false);
    expect(isTerminalState(null)).toBe(false);
  });
});
