'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RunEvent } from '@lathe/shared-contracts';
import {
  REPAIR_LIMIT,
  activeAgent,
  agentLogText,
  applyEvent,
  attemptStatus,
  emptyRunView,
  isTerminalState,
  stagesOf,
  type GateAttempt,
  type RunView,
  type Stage,
} from '../../lib/run-view';
import { GATE_LABEL } from '../../lib/gate-labels';
import { Ghost, runGhostLine } from '../ghost';
import { Card, CodeBlock, StatusChip } from '../ui';
import styles from './run.module.css';

/** The part of the browser `EventSource` this component uses. Tests pass a fixture source. */
export interface RunStreamSource {
  addEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
  readonly readyState: number;
}
export type CreateRunStream = (url: string) => RunStreamSource;

/** `EventSource.CLOSED`: the browser gave up and will not retry. */
const CLOSED = 2;

const defaultCreate: CreateRunStream = (url) => new EventSource(url);

/** Every C4 `RunEvent.type`. The Engine sends named events, so each type needs its own listener. */
const EVENT_TYPES = [
  'state_changed',
  'agent_event',
  'gate_result',
  'evidence_appended',
  'approval_recorded',
  'delivery_updated',
  'fault_injected',
] as const;

type Connection = 'connecting' | 'live' | 'reconnecting' | 'finished' | 'closed';

const STAGE_SYMBOL: Readonly<Record<Stage['status'], string>> = {
  done: '✓',
  active: '●',
  pending: '○',
  failed: '✕',
  skipped: '–',
};
const STAGE_WORD: Readonly<Record<Stage['status'], string>> = {
  done: 'Done',
  active: 'In progress',
  pending: 'Waiting',
  failed: 'Failed',
  skipped: 'Skipped',
};

const CONNECTION_TEXT: Readonly<Record<Connection, string>> = {
  connecting: 'Connecting to the run…',
  live: 'Live. Updates arrive without reloading.',
  reconnecting: 'Connection lost. Reconnecting and resuming where it stopped…',
  finished: 'The run ended. No more updates will arrive.',
  closed: 'The live connection is closed.',
};

function attemptTitle(attempt: number): string {
  return attempt === 0 ? 'First verification' : `Verification after repair ${String(attempt)}`;
}

export interface RunLiveProps {
  readonly runId: string;
  /** Test seam. In the browser this is `new EventSource(url)`. */
  readonly createStream?: CreateRunStream;
}

/**
 * Follows one factory run over the Engine's event stream (C4 `streamRunEvents`) and shows only
 * what the events say. The page is rebuilt from the stream, so a reload or a reconnect shows the
 * same timeline. Agent and gate text is untrusted and rendered as text.
 */
export function RunLive({ runId, createStream = defaultCreate }: RunLiveProps) {
  const [view, setView] = useState<RunView>(() => emptyRunView(runId));
  const [connection, setConnection] = useState<Connection>('connecting');
  const [skipped, setSkipped] = useState(0);
  const viewRef = useRef<RunView>(view);
  const sourceRef = useRef<RunStreamSource | null>(null);
  const allowGapRef = useRef(false);
  const openRef = useRef<(after: number) => void>(() => undefined);

  const close = useCallback(() => {
    sourceRef.current?.close();
    sourceRef.current = null;
  }, []);

  useEffect(() => {
    let disposed = false;

    function open(after: number) {
      close();
      const url =
        `/v1/runs/${encodeURIComponent(runId)}/events` +
        (after >= 0 ? `?after=${String(after)}` : '');
      const source = createStream(url);
      sourceRef.current = source;
      setConnection(after >= 0 ? 'reconnecting' : 'connecting');

      source.addEventListener('open', () => {
        if (!disposed && sourceRef.current === source) setConnection('live');
      });

      const onEvent = (raw: Event) => {
        if (disposed || sourceRef.current !== source) return;
        // The Engine reports a stream failure as an event named `error` that carries data. The
        // browser's own connection error has none, and is handled below.
        const data = 'data' in raw && typeof raw.data === 'string' ? raw.data : null;
        if (data === null) return;
        let json: unknown;
        try {
          json = JSON.parse(data);
        } catch {
          setSkipped((n) => n + 1);
          return;
        }
        const parsed = RunEvent.safeParse(json);
        if (!parsed.success) {
          // Deny by default: an event that does not match the contract is not shown.
          setSkipped((n) => n + 1);
          return;
        }
        const result = applyEvent(viewRef.current, parsed.data, {
          allowGap: allowGapRef.current,
        });
        if (result.outcome === 'gap') {
          // Events were skipped. Resume from the last one applied instead of showing holes.
          allowGapRef.current = true;
          openRef.current(viewRef.current.lastSeq);
          return;
        }
        if (result.outcome === 'applied') allowGapRef.current = false;
        if (result.outcome !== 'applied') return;
        viewRef.current = result.view;
        setView(result.view);
        if (isTerminalState(result.view.state)) {
          // The Engine ends the stream at a terminal state. Closing here stops the browser
          // from reconnecting to a finished run.
          close();
          setConnection('finished');
        }
      };
      for (const type of EVENT_TYPES) source.addEventListener(type, onEvent);

      source.addEventListener('error', (raw) => {
        if (disposed || sourceRef.current !== source) return;
        if ('data' in raw) {
          // The in-stream error event of the Engine. The stream ends after it.
          setConnection('closed');
          return;
        }
        if (isTerminalState(viewRef.current.state)) return;
        // Not closed: the browser retries on its own and resumes with Last-Event-ID.
        // Closed: the Engine refused the stream (not signed in, no access, too many streams).
        setConnection(source.readyState === CLOSED ? 'closed' : 'reconnecting');
      });
    }

    openRef.current = open;
    open(-1);
    return () => {
      disposed = true;
      close();
    };
  }, [runId, createStream, close]);

  const stages = stagesOf(view);
  const agent = activeAgent(view.state);
  const log = agentLogText(view);
  const ghost = runGhostLine(view);
  const live =
    connection === 'live' || connection === 'reconnecting' || connection === 'connecting';

  return (
    <div className={styles.stack}>
      <Ghost
        message={ghost.line}
        tone={ghost.boo ? 'boo' : 'guide'}
        {...(ghost.boo && view.fault !== null ? { label: view.fault.label } : {})}
      />
      <p role="status" className={styles.connection} data-connection={connection}>
        {CONNECTION_TEXT[connection]}
        {connection === 'closed' && !isTerminalState(view.state) && (
          <>
            {' '}
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                allowGapRef.current = false;
                openRef.current(viewRef.current.lastSeq);
              }}
            >
              Reconnect
            </button>
          </>
        )}
      </p>
      {skipped > 0 && (
        <p role="alert" className={styles.warning}>
          {skipped} update{skipped === 1 ? '' : 's'} did not match the API contract and{' '}
          {skipped === 1 ? 'was' : 'were'} not shown.
        </p>
      )}

      <Card title="Run" level={2}>
        <dl className={styles.meta}>
          <dt>State</dt>
          <dd>
            {view.state === null ? (
              <span className={styles.muted}>
                {live ? 'Waiting for the first update' : 'Unknown'}
              </span>
            ) : (
              <StatusChip status={view.state} />
            )}
          </dd>
          <dt>Active agent</dt>
          <dd>{agent ?? <span className={styles.muted}>None right now</span>}</dd>
          <dt>Repair attempts</dt>
          <dd data-testid="repair-counter">
            {view.repairs} of {REPAIR_LIMIT}
          </dd>
          {view.fault !== null && (
            <>
              <dt>Demo fault</dt>
              <dd className={styles.fault} data-testid="fault-label">
                {view.fault.name} ({view.fault.label})
              </dd>
            </>
          )}
        </dl>
      </Card>

      <Card title="Timeline" level={2}>
        <ol className={styles.stages} aria-label="Run stages">
          {stages.map((s) => (
            <li
              key={s.id}
              className={styles.stage}
              data-status={s.status}
              data-stage={s.id}
              aria-current={s.status === 'active' ? 'step' : undefined}
            >
              <span className={styles.symbol} aria-hidden="true">
                {STAGE_SYMBOL[s.status]}
              </span>
              <span className={styles.stageLabel}>{s.label}</span>
              <span className={styles.stageWord}>{STAGE_WORD[s.status]}</span>
              <span className={styles.stageDetail}>{s.detail}</span>
            </li>
          ))}
        </ol>
      </Card>

      {view.attempts.length === 0 ? (
        <Card title="Verification" level={2}>
          <p className={styles.muted}>
            No gate has reported yet. Gates run in a fresh verifier after the build.
          </p>
        </Card>
      ) : (
        view.attempts.map((a) => <AttemptCard key={a.attempt} attempt={a} fault={view.fault} />)
      )}

      <Card title="Agent output" level={2}>
        {log === '' ? (
          <p className={styles.muted}>No agent output yet.</p>
        ) : (
          <CodeBlock label="Agent output (untrusted, shown as plain text)" text={log} />
        )}
      </Card>

      <Outcome view={view} />
    </div>
  );
}

function AttemptCard({
  attempt,
  fault,
}: {
  readonly attempt: GateAttempt;
  readonly fault: RunView['fault'];
}) {
  const status = attemptStatus(attempt);
  return (
    <Card
      title={attemptTitle(attempt.attempt)}
      level={2}
      actions={
        status === 'running' ? (
          <span className={styles.muted}>Running</span>
        ) : (
          <StatusChip status={status} />
        )
      }
    >
      <ul className={styles.gates} aria-label={`Gates, ${attemptTitle(attempt.attempt)}`}>
        {attempt.gates.map((g) => (
          <li key={g.gate} className={styles.gate} data-gate={g.gate} data-status={g.status}>
            <span className={styles.gateName}>{GATE_LABEL[g.gate]}</span>
            <StatusChip status={g.status} />
            <span className={styles.muted}>
              {g.status === 'not_run' ? '' : `${String(g.durationMs)} ms`}
            </span>
            {g.status === 'failed' || g.status === 'error' ? (
              <div className={styles.red} data-testid={`failure-${g.gate}`}>
                <p className={styles.redTitle}>
                  {GATE_LABEL[g.gate]}: {g.summary}
                </p>
                {g.gate === 'tenant-isolation' && fault !== null && (
                  <p className={styles.fault}>{fault.label}</p>
                )}
                <ul className={styles.findings}>
                  {g.findings.map((f, i) => (
                    <li key={`${f.ruleId}-${String(i)}`}>
                      <span className={styles.severity}>{f.severity}</span> {f.message}
                      {f.path !== undefined && (
                        <>
                          {' '}
                          <code>
                            {f.path}
                            {f.line !== undefined ? `:${String(f.line)}` : ''}
                          </code>
                        </>
                      )}{' '}
                      <code>{f.ruleId}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              g.summary !== '' &&
              g.status !== 'not_run' && <span className={styles.muted}>{g.summary}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Outcome({ view }: { readonly view: RunView }) {
  const { state } = view;
  if (state === null) return null;
  let title: string | null = null;
  let text = '';
  if (state === 'AWAITING_APPROVAL') {
    title = 'Verified';
    text = 'Every gate passed in a fresh verifier. The run waits for the delivery approval.';
  } else if (state === 'DELIVERED') {
    title = 'Delivered';
    text = view.delivery?.prUrl ? 'A draft pull request is open.' : 'The run was delivered.';
  } else if (state === 'FAILED') {
    title = 'Run failed';
    text = `The run ended without a passing verification after ${String(view.repairs)} of ${String(REPAIR_LIMIT)} repair attempts. The failing gate is shown above.`;
  } else if (state === 'CANCELLED') {
    title = 'Run cancelled';
    text = 'The run was cancelled before it finished.';
  }
  if (title === null) return null;
  return (
    <Card title="Result" level={2}>
      <p className={styles.outcome} data-testid="run-outcome" data-state={state}>
        <strong>{title}.</strong> {text}
      </p>
    </Card>
  );
}
