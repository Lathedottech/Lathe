import type { Metadata } from 'next';
import { FAULT_LABEL } from '@lathe/shared-contracts';
import { RunLive } from '../../../../components/run';
import { FailureState, PageHeader, SectionGuard } from '../../../../components/shell';
import { engineGet } from '../../../../lib/engine';
import { engineContext } from '../../../../lib/engine-server';

export const metadata: Metadata = { title: 'Factory run' };

async function RunDetail({ runId }: { readonly runId: string }) {
  const ctx = await engineContext();
  const run = await engineGet(ctx, 'getRun', { runId });
  if (!run.ok) return <FailureState failure={run} />;
  const r = run.data;
  // The title is a convenience. A role without `specs.read` still sees the run.
  const spec = await engineGet(ctx, 'getSpec', { specId: r.specId });
  const project = `/projects/${encodeURIComponent(r.projectId)}`;
  const mode =
    r.faultInjection !== null
      ? `Demo run with the fault ${r.faultInjection} (${FAULT_LABEL})`
      : r.demo
        ? 'Demo run'
        : 'Standard run';

  return (
    <>
      <PageHeader
        title={`Factory run ${r.id.slice(0, 8)}`}
        lede={
          spec.ok
            ? `From “${spec.data.title}”, version ${String(spec.data.version)}. ${mode}.`
            : `${mode}.`
        }
      />
      <p>
        <a href={project}>Back to the project</a>
        {r.planId !== null && (
          <>
            {' · '}
            <a href={`${project}/plans/${encodeURIComponent(r.planId)}`}>Review the plan</a>
          </>
        )}
        {' · '}
        <a href={`/verification/${encodeURIComponent(r.id)}`}>Verification and evidence</a>
        {' · '}
        <a href={`/deliveries/${encodeURIComponent(r.id)}`}>Delivery</a>
      </p>
      <RunLive runId={r.id} />
    </>
  );
}

export default async function RunPage({ params }: { readonly params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return (
    <SectionGuard href="/runs">
      <RunDetail runId={runId} />
    </SectionGuard>
  );
}
