import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { RunEvent } from '@lathe/shared-contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_RUN_ID, fixtureEvents, upToGate, upToState } from '../../lib/run-view.fixtures';
import { RunLive, type RunStreamSource } from './run-live';

/**
 * STREAM FIXTURE. Stands in for the browser's `EventSource`: named events, a `readyState`,
 * and an `error` event with or without data. The events it plays are the RECORDED-EVENT FIXTURE
 * of run-view.fixtures.ts. No Engine is involved, and nothing here is an Engine run.
 */
class FixtureStream implements RunStreamSource {
  readyState = 0;
  closed = false;
  private readonly listeners = new Map<string, ((event: Event) => void)[]>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  close(): void {
    this.closed = true;
    this.readyState = 2;
  }
  private dispatch(type: string, event: Event): void {
    for (const l of this.listeners.get(type) ?? []) l(event);
  }
  open(): void {
    this.readyState = 1;
    act(() => this.dispatch('open', new Event('open')));
  }
  send(event: RunEvent): void {
    act(() =>
      this.dispatch(event.type, new MessageEvent(event.type, { data: JSON.stringify(event) })),
    );
  }
  sendRaw(type: string, data: string): void {
    act(() => this.dispatch(type, new MessageEvent(type, { data })));
  }
  sendAll(events: readonly RunEvent[]): void {
    for (const e of events) this.send(e);
  }
  /** The browser's own connection error: a plain event with no data. */
  connectionError(readyState: number): void {
    this.readyState = readyState;
    act(() => this.dispatch('error', new Event('error')));
  }
  /** The Engine's in-stream failure: an event named `error` that carries data. */
  engineError(): void {
    act(() => this.dispatch('error', new MessageEvent('error', { data: '{"code":"internal"}' })));
  }
}

function setup() {
  const streams: FixtureStream[] = [];
  const createStream = (url: string): RunStreamSource => {
    const s = new FixtureStream(url);
    streams.push(s);
    return s;
  };
  render(<RunLive runId={FIXTURE_RUN_ID} createStream={createStream} />);
  const first = streams[0];
  if (first === undefined) throw new Error('RunLive did not open a stream');
  return { streams, first };
}

afterEach(cleanup);

const stage = (id: string) => {
  const el = document.querySelector(`[data-stage="${id}"]`);
  if (el === null) throw new Error(`no stage ${id}`);
  return el;
};
const connection = () => screen.getAllByRole('status')[0]?.textContent ?? '';

describe('RunLive connection', () => {
  it('opens one stream for the run, from the start, and says it is connecting', () => {
    const { streams, first } = setup();
    expect(streams).toHaveLength(1);
    expect(first.url).toBe(`/v1/runs/${FIXTURE_RUN_ID}/events`);
    expect(connection()).toMatch(/Connecting/);
  });

  it('says it is live once the stream opens', () => {
    const { first } = setup();
    first.open();
    expect(connection()).toMatch(/Live\. Updates arrive without reloading/);
  });

  it('closes the stream when the page is left, so the per-user stream limit is not used up', () => {
    const { first } = setup();
    cleanup();
    expect(first.closed).toBe(true);
  });

  it('shows no state and no result before the first event, instead of inventing one', () => {
    setup();
    expect(screen.getByText('Waiting for the first update')).toBeTruthy();
    expect(screen.queryByTestId('run-outcome')).toBeNull();
    expect(stage('plan').getAttribute('data-status')).toBe('pending');
  });
});

describe('RunLive timeline', () => {
  it('follows a run that needed no repair', () => {
    const { first } = setup();
    first.open();
    first.sendAll(fixtureEvents('clean'));
    expect(stage('verify').getAttribute('data-status')).toBe('done');
    expect(stage('repair').getAttribute('data-status')).toBe('skipped');
    expect(stage('draft-pr').getAttribute('data-status')).toBe('active');
    expect(screen.getByTestId('run-outcome').textContent).toMatch(/Verified/);
    expect(screen.getByTestId('repair-counter').textContent).toBe('0 of 3');
    expect(screen.queryByTestId('fault-label')).toBeNull();
  });

  it('shows the active agent and the stage in progress while the builder works', () => {
    const { first } = setup();
    first.open();
    first.sendAll(upToState(fixtureEvents('repaired'), 'BUILDING'));
    expect(stage('build').getAttribute('data-status')).toBe('active');
    expect(stage('build').getAttribute('aria-current')).toBe('step');
    expect(screen.getByText('builder')).toBeTruthy();
  });

  it('keeps the stream open while waiting for the delivery approval', () => {
    const { first } = setup();
    first.sendAll(fixtureEvents('repaired'));
    expect(first.closed).toBe(false);
  });
});

describe('RunLive failing gate', () => {
  it('shows the real tenant-isolation failure and the injected-fault label', () => {
    const { first } = setup();
    first.sendAll(upToGate(fixtureEvents('repaired'), 0, 'tenant-isolation'));
    const card = screen.getByTestId('failure-tenant-isolation');
    expect(within(card).getByText(/Org B could read 3 tickets that belong to Org A/)).toBeTruthy();
    expect(within(card).getByText('apps/support-desk/src/tickets/list.ts:42')).toBeTruthy();
    expect(within(card).getByText('tenant-isolation/cross-org-read')).toBeTruthy();
    expect(within(card).getByText('injected by Lathe')).toBeTruthy();
    expect(stage('verify').getAttribute('data-status')).toBe('failed');
  });

  it('does not label a failure as injected when no fault was injected', () => {
    // A real failure on a run with no fault_injected event: the card must not claim one.
    const { first } = setup();
    const failing = fixtureEvents('repaired').filter((e) => e.type !== 'fault_injected');
    first.sendAll(
      upToGate(
        failing.map((e, seq) => ({ ...e, seq }) as RunEvent),
        0,
        'tenant-isolation',
      ),
    );
    const card = screen.getByTestId('failure-tenant-isolation');
    expect(within(card).queryByText('injected by Lathe')).toBeNull();
    expect(screen.queryByTestId('fault-label')).toBeNull();
  });

  it('keeps the first failure visible after the repaired run passes', () => {
    const { first } = setup();
    first.sendAll(fixtureEvents('repaired'));
    expect(screen.getByTestId('failure-tenant-isolation')).toBeTruthy();
    expect(screen.getByText('Verification after repair 1')).toBeTruthy();
    expect(screen.getByTestId('repair-counter').textContent).toBe('1 of 3');
    expect(screen.getByTestId('fault-label').textContent).toContain('injected by Lathe');
    expect(stage('verify-again').getAttribute('data-status')).toBe('done');
  });

  it('ends a run that exhausted its repairs as failed, with the evidence, and stops listening', () => {
    const { first } = setup();
    first.open();
    first.sendAll(fixtureEvents('unrepaired'));
    const outcome = screen.getByTestId('run-outcome');
    expect(outcome.getAttribute('data-state')).toBe('FAILED');
    expect(outcome.textContent).toMatch(/3 of 3 repair attempts/);
    expect(screen.getAllByTestId('failure-tenant-isolation')).toHaveLength(4);
    expect(first.closed).toBe(true);
    expect(connection()).toMatch(/The run ended/);
  });
});

describe('RunLive untrusted content', () => {
  it('renders agent output as text and never as markup', () => {
    const { first } = setup();
    const events = fixtureEvents('clean');
    const hostile = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    const first0 = events[0] as RunEvent;
    first.send(first0);
    first.send(
      RunEvent.parse({
        runId: FIXTURE_RUN_ID,
        seq: 1,
        at: first0.at,
        type: 'agent_event',
        event: {
          type: 'agent_message_chunk',
          sessionId: 's',
          seq: 0,
          at: first0.at,
          text: hostile,
        },
      }),
    );
    expect(
      screen.getByText(new RegExp(hostile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))),
    ).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
  });

  it('does not show an update that fails the API contract, and says so', () => {
    const { first } = setup();
    first.sendRaw(
      'state_changed',
      JSON.stringify({ runId: FIXTURE_RUN_ID, seq: 0, type: 'state_changed', to: 'SHIPPED' }),
    );
    first.sendRaw('gate_result', 'not json');
    expect(screen.getByRole('alert').textContent).toMatch(
      /2 updates did not match the API contract/,
    );
    expect(screen.queryByTestId('run-outcome')).toBeNull();
    expect(screen.getByText('Waiting for the first update')).toBeTruthy();
  });
});

describe('RunLive reconnect', () => {
  it('ignores an update it already showed', () => {
    const { first } = setup();
    const events = upToState(fixtureEvents('repaired'), 'REPAIRING');
    first.sendAll(events);
    first.sendAll(events);
    expect(screen.getByTestId('repair-counter').textContent).toBe('1 of 3');
  });

  it('resumes from the last update it showed when events were skipped', () => {
    const { streams, first } = setup();
    const events = fixtureEvents('repaired');
    first.sendAll(events.slice(0, 3));
    first.send(events[6] as RunEvent);
    expect(first.closed).toBe(true);
    expect(streams).toHaveLength(2);
    expect(streams[1]?.url).toBe(`/v1/runs/${FIXTURE_RUN_ID}/events?after=2`);
    // Nothing from the skipped event was shown.
    expect(stage('build').getAttribute('data-status')).toBe('active');
    // A late event from the abandoned stream is ignored. Event 3 is the builder's first message,
    // so it would show in the agent output if it were accepted.
    expect(screen.queryByText(/Adding the article routes/)).toBeNull();
    first.send(events[3] as RunEvent);
    expect(screen.queryByText(/Adding the article routes/)).toBeNull();
  });

  it('applies the resumed events in order', () => {
    const { streams, first } = setup();
    const events = fixtureEvents('clean');
    first.sendAll(events.slice(0, 3));
    first.send(events[6] as RunEvent);
    const second = streams[1] as FixtureStream;
    second.open();
    second.sendAll(events.slice(3));
    expect(screen.getByTestId('run-outcome').textContent).toMatch(/Verified/);
  });

  it('shows reconnecting when the browser loses the connection, and lets the browser retry', () => {
    const { streams, first } = setup();
    first.open();
    first.connectionError(0);
    expect(connection()).toMatch(/Reconnecting and resuming/);
    // The browser reconnects by itself with Last-Event-ID, so no second stream is opened.
    expect(streams).toHaveLength(1);
    first.open();
    expect(connection()).toMatch(/Live/);
  });

  it('does not claim a reconnect after the run ended', () => {
    const { first } = setup();
    first.sendAll(fixtureEvents('unrepaired'));
    first.connectionError(0);
    expect(connection()).toMatch(/The run ended/);
  });

  it('tells the user when the Engine refuses or ends the stream, and offers to reconnect', () => {
    const { streams, first } = setup();
    first.open();
    first.sendAll(fixtureEvents('repaired').slice(0, 4));
    first.connectionError(2);
    expect(connection()).toMatch(/The live connection is closed/);
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
    expect(streams).toHaveLength(2);
    expect(streams[1]?.url).toBe(`/v1/runs/${FIXTURE_RUN_ID}/events?after=3`);
  });

  it('treats an in-stream Engine error as a closed connection, not as an update', () => {
    const { first } = setup();
    first.open();
    first.engineError();
    expect(connection()).toMatch(/The live connection is closed/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
