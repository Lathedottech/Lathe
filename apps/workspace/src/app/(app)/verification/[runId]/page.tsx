import type { Metadata } from 'next';
import { FAULT_LABEL, type PatchView } from '@lathe/shared-contracts';
import {
  EvidenceSection,
  KeyResults,
  PatchSection,
  ReportCard,
} from '../../../../components/verification';
import verification from '../../../../components/verification/verification.module.css';
import { BOO_LINE, Ghost, isFaultCaught } from '../../../../components/ghost';
import { FailureState, PageHeader, SectionGuard } from '../../../../components/shell';
import { Card, EmptyState, StatusChip } from '../../../../components/ui';
import { collectPages } from '../../../../lib/collect-pages';
import { engineGet } from '../../../../lib/engine';
import { engineContext } from '../../../../lib/engine-server';
import {
  checkEvidenceChain,
  checkPatchHash,
  checkReportHash,
  inRunOrder,
} from '../../../../lib/evidence-view';

export const metadata: Metadata = { title: 'Verification' };

const EVIDENCE_PAGE_SIZE = '100';

const reportTitle = (index: number) =>
  index === 0 ? 'First verification' : `Verification after repair ${String(index)}`;
const patchTitle = (attempt: number) =>
  attempt === 0 ? 'Build patch' : `Repair patch ${String(attempt)}`;

async function VerificationDetail({ runId }: { readonly runId: string }) {
  const ctx = await engineContext();
  const run = await engineGet(ctx, 'getRun', { runId });
  if (!run.ok) return <FailureState failure={run} />;
  const r = run.data;

  const [reportsResult, evidenceResult] = await Promise.all([
    engineGet(ctx, 'listVerificationReports', { runId }),
    collectPages((cursor) =>
      engineGet(
        ctx,
        'listEvidence',
        { runId },
        { limit: EVIDENCE_PAGE_SIZE, ...(cursor === undefined ? {} : { cursor }) },
      ),
    ),
  ]);

  // One patch per build or repair attempt. An attempt the Engine does not know is skipped, not invented.
  const patchResults = await Promise.all(
    Array.from({ length: r.repairAttempts + 1 }, async (_, attempt) => ({
      attempt,
      result: await engineGet(ctx, 'getPatch', { runId, attempt: String(attempt) }),
    })),
  );

  const reports = reportsResult.ok ? inRunOrder(reportsResult.data) : [];
  const reportHashes = await Promise.all(reports.map((x) => checkReportHash(x)));
  const patches = await Promise.all(
    patchResults
      .flatMap(({ attempt, result }) =>
        result.ok ? [{ attempt, view: result.data as PatchView }] : [],
      )
      .map(async (p) => ({ ...p, hash: await checkPatchHash(p.view.patch) })),
  );
  const chain = evidenceResult.ok ? checkEvidenceChain(evidenceResult.items, runId) : null;
  const latest = reports.at(-1);
  const caught = reports.some((x) =>
    isFaultCaught({ gates: x.gates, faultInjected: x.faultInjection !== null }),
  );
  const mode =
    r.faultInjection !== null
      ? `Demo run with the fault ${r.faultInjection} (${FAULT_LABEL})`
      : r.demo
        ? 'Demo run'
        : 'Standard run';
  const base = `/runs/${encodeURIComponent(r.id)}`;

  return (
    <>
      <PageHeader title={`Verification of run ${r.id.slice(0, 8)}`} lede={`${mode}.`} />
      {caught && latest?.overall !== 'passed' ? (
        <Ghost tone="boo" message={BOO_LINE} label={FAULT_LABEL} />
      ) : (
        <Ghost
          message={
            latest === undefined
              ? 'No gate has reported yet. Results appear here when the Engine records them.'
              : caught
                ? 'The tenant-isolation gate caught the fault, the repair held, and a fresh verifier passed it.'
                : 'Every result below came from a fresh verifier, not from the agent.'
          }
        />
      )}
      <p>
        <a href={base}>Back to the live run</a>
        {' · '}
        <a href={`/deliveries/${encodeURIComponent(r.id)}`}>Delivery of this run</a>
        {' · '}
        <StatusChip status={r.state} />
      </p>
      <div className={verification.stack}>
        {reportsResult.ok ? (
          latest === undefined ? (
            <EmptyState
              title="No verification has reported yet"
              description="Gates run in a fresh verifier after the build. Their results appear here as soon as the Engine records them."
            />
          ) : (
            <>
              <Card
                title={`Key results, ${reportTitle(reports.length - 1).toLowerCase()}`}
                level={2}
              >
                <KeyResults report={latest} />
              </Card>
              {reports.map((report, i) => {
                const hash = reportHashes[i];
                return hash === undefined ? null : (
                  <ReportCard
                    key={report.resultHash + String(i)}
                    report={report}
                    title={reportTitle(i)}
                    hash={hash}
                  />
                );
              })}
            </>
          )
        ) : (
          <FailureState failure={reportsResult} />
        )}

        {evidenceResult.ok && chain !== null ? (
          <EvidenceSection
            entries={evidenceResult.items}
            check={chain}
            truncated={evidenceResult.truncated}
          />
        ) : (
          !evidenceResult.ok && <FailureState failure={evidenceResult} />
        )}

        <Card title="Patches" level={2}>
          {patches.length === 0 ? (
            <p className={verification.muted}>
              {patchResults.some((p) => !p.result.ok && p.result.kind === 'forbidden')
                ? 'Your role cannot read the patches of this run.'
                : 'No patch has been recorded for this run yet.'}
            </p>
          ) : (
            patches.map((p) => (
              <PatchSection
                key={p.attempt}
                view={p.view}
                title={patchTitle(p.attempt)}
                hash={p.hash}
                injectedFault={
                  p.attempt === 0 && r.faultInjection !== null
                    ? { name: r.faultInjection, label: FAULT_LABEL }
                    : null
                }
              />
            ))
          )}
        </Card>
      </div>
    </>
  );
}

export default async function VerificationPage({
  params,
}: {
  readonly params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  return (
    <SectionGuard href="/verification">
      <VerificationDetail runId={runId} />
    </SectionGuard>
  );
}
