import type { Metadata } from 'next';
import type { RunState } from '@lathe/shared-contracts';
import { HashResult, InjectedLabel } from '../../../../components/verification';
import verification from '../../../../components/verification/verification.module.css';
import { FailureState, PageHeader, SectionGuard } from '../../../../components/shell';
import { Badge, Button, Card, EmptyState, StatusChip } from '../../../../components/ui';
import { engineGet } from '../../../../lib/engine';
import { engineContext } from '../../../../lib/engine-server';
import { checkReportHash, inRunOrder, safeHttpsUrl } from '../../../../lib/evidence-view';

export const metadata: Metadata = { title: 'Delivery' };

/** What a run without a delivery is doing, said from its real state. */
function noDeliveryText(state: RunState): string {
  switch (state) {
    case 'AWAITING_APPROVAL':
      return 'The run is verified. The Engine has not opened a draft pull request for it yet.';
    case 'DELIVERED':
      return 'The run is marked delivered, but the Engine has no delivery record for it.';
    case 'FAILED':
      return 'The run failed, so nothing is delivered.';
    case 'CANCELLED':
      return 'The run was cancelled, so nothing is delivered.';
    default:
      return 'The run has not passed verification yet. A delivery starts only after every gate passes.';
  }
}

async function DeliveryDetail({ runId }: { readonly runId: string }) {
  const ctx = await engineContext();
  const run = await engineGet(ctx, 'getRun', { runId });
  if (!run.ok) return <FailureState failure={run} />;
  const r = run.data;
  const [delivery, reportsResult] = await Promise.all([
    engineGet(ctx, 'getDelivery', { runId }),
    engineGet(ctx, 'listVerificationReports', { runId }),
  ]);
  const latest = reportsResult.ok ? inRunOrder(reportsResult.data).at(-1) : undefined;
  const hash = latest === undefined ? null : await checkReportHash(latest);
  const prLink = delivery.ok && delivery.data !== null ? safeHttpsUrl(delivery.data.prUrl) : null;

  return (
    <>
      <PageHeader title={`Delivery of run ${r.id.slice(0, 8)}`} />
      {r.faultInjection !== null && (
        <p className={verification.fault} data-testid="delivery-fault">
          Demo run with the fault {r.faultInjection} <InjectedLabel />
        </p>
      )}
      <p>
        <a href={`/runs/${encodeURIComponent(r.id)}`}>Back to the live run</a>
        {' · '}
        <a href={`/verification/${encodeURIComponent(r.id)}`}>Verification and evidence</a>
        {' · '}
        <StatusChip status={r.state} />
      </p>
      <div className={verification.stack}>
        <Card title="What was verified" level={2}>
          {latest === undefined || hash === null ? (
            <p className={verification.muted}>No verification result is available for this run.</p>
          ) : (
            <dl className={verification.meta}>
              <dt>Latest result</dt>
              <dd>
                <StatusChip status={latest.overall} />
              </dd>
              <dt>Commit</dt>
              <dd>
                <code className={verification.hash}>{latest.commit}</code>
              </dd>
              <dt>Result hash</dt>
              <dd>
                <code className={verification.hash}>{latest.resultHash}</code>
                <br />
                <HashResult
                  check={hash}
                  what="the result hash from the commit, harness, policy and gate results"
                />
              </dd>
            </dl>
          )}
        </Card>

        {delivery.ok ? (
          delivery.data === null ? (
            <EmptyState title="No delivery yet" description={noDeliveryText(r.state)} />
          ) : (
            <Card title="Draft pull request" level={2}>
              <dl className={verification.meta} data-testid="delivery">
                <dt>Branch</dt>
                <dd>
                  <code>{delivery.data.branch}</code>
                </dd>
                <dt>Pull request</dt>
                <dd>
                  {delivery.data.prNumber === null ? (
                    'Not opened yet'
                  ) : prLink !== null ? (
                    <a href={prLink} rel="noopener noreferrer" target="_blank">
                      Pull request #{delivery.data.prNumber}
                    </a>
                  ) : (
                    <>Pull request #{delivery.data.prNumber} (no safe link to show)</>
                  )}
                </dd>
                <dt>State</dt>
                <dd>
                  <Badge>Draft</Badge>
                </dd>
                <dt>Checks</dt>
                <dd>
                  <Badge>{delivery.data.checks}</Badge>
                </dd>
                <dt>Updated</dt>
                <dd>{new Date(delivery.data.updatedAt).toLocaleString('en')}</dd>
              </dl>
            </Card>
          )
        ) : (
          <FailureState failure={delivery} />
        )}

        <Card title="Approval" level={2}>
          <p id="delivery-approval-reason" data-testid="approval-unavailable">
            Approving a delivery needs the Engine to show the exact content being approved, with its
            hash. The API does not show that hash yet, so the approval cannot be recorded from this
            page. Review the evidence on the verification page.
          </p>
          <div className={verification.row}>
            <Button variant="primary" disabled aria-describedby="delivery-approval-reason">
              Approve delivery
            </Button>
            <Button variant="danger" disabled aria-describedby="delivery-approval-reason">
              Reject delivery
            </Button>
          </div>
          <p className={verification.muted}>
            Lathe never merges or deploys. A person reviews the draft pull request and merges it on
            GitHub.
          </p>
        </Card>
      </div>
    </>
  );
}

export default async function DeliveryPage({
  params,
}: {
  readonly params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  return (
    <SectionGuard href="/deliveries">
      <DeliveryDetail runId={runId} />
    </SectionGuard>
  );
}
