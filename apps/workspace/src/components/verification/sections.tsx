import {
  FAULT_LABEL,
  type EvidenceEntry,
  type Finding,
  type GateId,
  type PatchView,
  type VerificationReport,
} from '@lathe/shared-contracts';
import type { ChainCheck, HashCheck } from '../../lib/evidence-view';
import { GATE_LABEL } from '../../lib/gate-labels';
import { shortHash } from '../../lib/project-view';
import { Badge, Card, DiffBlock, StatusChip, Table, type Column } from '../ui';
import styles from './verification.module.css';

const when = (iso: string) => new Date(iso).toLocaleString('en');

/** A hash check as text and a symbol, so color is never the only signal. */
export function HashResult({ check, what }: { readonly check: HashCheck; readonly what: string }) {
  return (
    <span className={styles.check} data-ok={check.ok} data-testid="hash-check">
      <span aria-hidden="true">{check.ok ? '✓' : '✕'}</span>
      {check.ok
        ? `Matches: ${what} recomputed here is the same hash.`
        : `Does not match: ${what} recomputed here is different from the hash the Engine sent.`}
    </span>
  );
}

/** The three results the demo is about, taken from one report. */
const KEY_GATES: readonly GateId[] = ['tenant-isolation', 'rbac', 'security'];

function FindingList({ findings }: { readonly findings: readonly Finding[] }) {
  return (
    <ul className={styles.findings}>
      {findings.map((f, i) => (
        <li key={`${f.ruleId}-${String(i)}`}>
          <Badge>{f.severity}</Badge> {f.message}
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
  );
}

/**
 * The label the demo must keep visible wherever a fault is involved. It is shown only when the
 * Engine recorded a fault for the run (`fault_injection` evidence or the run's own record), never
 * because a gate failed.
 */
export function InjectedLabel() {
  return (
    <span className={styles.injected} data-testid="injected-label">
      {FAULT_LABEL}
    </span>
  );
}

export function KeyResults({
  report,
  injected,
}: {
  readonly report: VerificationReport;
  /** The run has an injected demo fault. Labels a failing gate on the injected run. */
  readonly injected: boolean;
}) {
  return (
    <div className={styles.key} data-testid="key-results">
      {KEY_GATES.map((id) => {
        const gate = report.gates.find((g) => g.gate === id);
        if (gate === undefined) return null;
        const failed = gate.status === 'failed' || gate.status === 'error';
        return (
          <div key={id} className={styles.keyItem} data-status={gate.status} data-gate={id}>
            <strong>{GATE_LABEL[id]}</strong>
            <StatusChip status={gate.status} />
            {failed && injected && id === 'tenant-isolation' && <InjectedLabel />}
            {gate.status === 'not_run' && (
              <span className={styles.muted}>Not run: an earlier gate did not pass.</span>
            )}
            {gate.findings.length > 0 && <FindingList findings={gate.findings} />}
          </div>
        );
      })}
    </div>
  );
}

export function ReportCard({
  report,
  title,
  hash,
}: {
  readonly report: VerificationReport;
  readonly title: string;
  readonly hash: HashCheck;
}) {
  const columns: readonly Column<VerificationReport['gates'][number]>[] = [
    { key: 'gate', header: 'Gate', cell: (g) => GATE_LABEL[g.gate] },
    {
      key: 'status',
      header: 'Result',
      cell: (g) => (
        <>
          <StatusChip status={g.status} />
          {report.faultInjection !== null &&
            (g.status === 'failed' || g.status === 'error') &&
            g.gate === 'tenant-isolation' && <InjectedLabel />}
        </>
      ),
    },
    {
      key: 'time',
      header: 'Time',
      align: 'end',
      cell: (g) => (g.status === 'not_run' ? '' : `${String(g.durationMs)} ms`),
    },
    {
      key: 'detail',
      header: 'Detail',
      cell: (g) =>
        g.findings.length > 0 ? <FindingList findings={g.findings} /> : (g.summary ?? ''),
    },
  ];
  return (
    <Card title={title} level={2} actions={<StatusChip status={report.overall} />}>
      {report.faultInjection !== null && (
        <p className={styles.fault} data-testid="report-fault">
          Demo fault {report.faultInjection.name} ({report.faultInjection.label})
        </p>
      )}
      <dl className={styles.meta}>
        <dt>Commit</dt>
        <dd>
          <code className={styles.hash}>{report.commit}</code>
        </dd>
        <dt>Result hash</dt>
        <dd>
          <code className={styles.hash} data-testid="result-hash">
            {report.resultHash}
          </code>
          <br />
          <HashResult
            check={hash}
            what="the result hash from the commit, harness, policy and gate results"
          />
        </dd>
        <dt>Harness hash</dt>
        <dd>
          <code className={styles.hash}>{report.harnessSha256}</code>
        </dd>
        <dt>Policy hash</dt>
        <dd>
          <code className={styles.hash}>{report.policySha256}</code>
        </dd>
        <dt>Ran</dt>
        <dd>
          {when(report.startedAt)} to {when(report.finishedAt)}
        </dd>
      </dl>
      <Table
        caption={`Gate results, ${title}`}
        columns={columns}
        rows={report.gates}
        rowKey={(g) => g.gate}
        empty={null}
      />
    </Card>
  );
}

const KIND_LABEL: Readonly<Record<EvidenceEntry['kind'], string>> = {
  state_change: 'State change',
  agent_event: 'Agent event',
  patch: 'Patch',
  gate_result: 'Gate result',
  verification_report: 'Verification report',
  fault_injection: 'Fault injection',
  approval: 'Approval',
  delivery: 'Delivery',
};

export function EvidenceSection({
  entries,
  check,
  truncated,
}: {
  readonly entries: readonly EvidenceEntry[];
  readonly check: ChainCheck;
  readonly truncated: boolean;
}) {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  const columns: readonly Column<EvidenceEntry>[] = [
    { key: 'seq', header: '#', align: 'end', cell: (e) => String(e.seq) },
    { key: 'kind', header: 'Kind', cell: (e) => KIND_LABEL[e.kind] },
    // Untrusted text from the Engine: rendered as text by React.
    { key: 'summary', header: 'Summary', cell: (e) => e.summary },
    {
      key: 'hash',
      header: 'Hash',
      cell: (e) => (
        <code className={styles.hash} title={e.sha256}>
          {shortHash(e.sha256)}
        </code>
      ),
    },
    {
      key: 'prev',
      header: 'Previous',
      cell: (e) =>
        e.prevSha256 === null ? (
          'none (first entry)'
        ) : (
          <code className={styles.hash} title={e.prevSha256}>
            {shortHash(e.prevSha256)}
          </code>
        ),
    },
  ];
  return (
    <Card title="Evidence" level={2}>
      {entries.length === 0 ? null : check.ok ? (
        <p className={styles.banner} data-tone="ok" data-testid="chain-status">
          ✓ Chain linked: all {check.checked} entries name the hash of the entry before them.
          {truncated ? ' Only the first entries were read, so this covers those.' : ''}
        </p>
      ) : (
        <div className={styles.banner} data-tone="bad" role="alert" data-testid="chain-status">
          ✕ Chain broken: the evidence does not link up. Do not rely on it.
          <ul className={styles.problems}>
            {check.problems.slice(0, 10).map((p) => (
              <li key={`${p.code}-${String(p.seq)}`}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
      <p className={styles.muted}>
        This checks that each entry names the hash of the one before it. It cannot recompute an
        entry&apos;s own hash, because the API does not include the entry&apos;s content. The
        Engine&apos;s own chain check is the authority.
      </p>
      <Table
        caption="Evidence entries of this run"
        columns={columns}
        rows={sorted}
        rowKey={(e) => String(e.seq)}
        empty={<p className={styles.muted}>No evidence has been recorded for this run yet.</p>}
      />
    </Card>
  );
}

export function PatchSection({
  view,
  title,
  hash,
  injected,
}: {
  readonly view: PatchView;
  readonly title: string;
  readonly hash: HashCheck;
  /** The build patch of a run with an injected fault. Derived from the run record, not from the diff. */
  readonly injected: boolean;
}) {
  return (
    <Card title={title} level={3} actions={injected ? <InjectedLabel /> : undefined}>
      <dl className={styles.meta}>
        <dt>Base commit</dt>
        <dd>
          <code className={styles.hash}>{view.patch.baseCommit}</code>
        </dd>
        <dt>Patch hash</dt>
        <dd>
          <code className={styles.hash}>{view.patch.sha256}</code>
          <br />
          <HashResult check={hash} what="the hash of the diff text" />
        </dd>
        <dt>Files</dt>
        <dd>
          <ul className={styles.files}>
            {view.patch.files.map((f) => (
              <li key={f}>
                <code>{f}</code>
              </li>
            ))}
          </ul>
        </dd>
      </dl>
      <DiffBlock label={`Diff, ${title} (untrusted, shown as plain text)`} diff={view.patch.diff} />
    </Card>
  );
}
