import type { Metadata } from 'next';
import { DecisionPanel } from '../../../../../../components/project';
import project from '../../../../../../components/project/project.module.css';
import { FailureState, PageHeader, SectionGuard } from '../../../../../../components/shell';
import { Badge, Card, ErrorState } from '../../../../../../components/ui';
import { engineGet } from '../../../../../../lib/engine';
import { engineContext, requireSession } from '../../../../../../lib/engine-server';
import { decisionAvailability, planNeedsReapproval } from '../../../../../../lib/project-view';

export const metadata: Metadata = { title: 'Plan' };

async function PlanDetail({
  projectId,
  planId,
}: {
  readonly projectId: string;
  readonly planId: string;
}) {
  const ctx = await engineContext();
  const plan = await engineGet(ctx, 'getPlan', { planId });
  if (!plan.ok) return <FailureState failure={plan} />;
  const [spec, session] = await Promise.all([
    engineGet(ctx, 'getSpec', { specId: plan.data.specId }),
    requireSession(),
  ]);
  if (!spec.ok) return <FailureState failure={spec} />;
  // A plan of another project is reported the same way as a missing one.
  if (spec.data.projectId !== projectId)
    return <ErrorState title="Not found" message="Plan not found." />;

  const p = plan.data;
  const permissions = session.ok ? session.me.permissions : [];
  const stale = planNeedsReapproval(p, spec.data);
  const specSuperseded = spec.data.status === 'superseded';
  const base = `/projects/${encodeURIComponent(projectId)}`;

  return (
    <>
      <PageHeader
        title="Task plan"
        lede={`From “${spec.data.title}”, version ${spec.data.version}`}
      />
      <p>
        <a href={base}>Back to the project</a>
        {' · '}
        <a href={`${base}/specs/${encodeURIComponent(spec.data.id)}`}>Read the specification</a>
      </p>

      {stale && (
        <p className={project.banner} role="status">
          This plan needs approving again: the specification it was made from has been replaced by a
          newer version, so the earlier approval no longer applies.
        </p>
      )}

      <Card title="Details" level={2}>
        <dl className={project.meta}>
          <dt>Status</dt>
          <dd>
            <Badge>{p.status}</Badge>
          </dd>
          <dt>Created</dt>
          <dd>{new Date(p.createdAt).toLocaleString('en')}</dd>
          <dt>Content hash</dt>
          <dd>
            <code>{p.contentSha256}</code>
          </dd>
        </dl>
      </Card>

      <Card title={`Tasks (${p.tasks.length})`} level={2}>
        <ol className={project.tasks}>
          {p.tasks.map((t) => (
            <li key={t.key} className={project.task}>
              <span className={project.taskTitle}>
                <code>{t.key}</code> {t.title}
              </span>
              <span className={project.hint}>May change</span>
              <ul className={project.list}>
                {t.paths.map((path) => (
                  <li key={path}>
                    <code>{path}</code>
                  </li>
                ))}
              </ul>
              <span className={project.hint}>Acceptance checks</span>
              <ul className={project.list}>
                {t.acceptanceChecks.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              {t.dependsOn.length > 0 && (
                <span className={project.hint}>Depends on {t.dependsOn.join(', ')}</span>
              )}
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Decision" level={2}>
        <DecisionPanel
          kind="plan"
          subjectId={p.id}
          contentSha256={p.contentSha256}
          availability={decisionAvailability('plan', p.status, permissions, { specSuperseded })}
        />
      </Card>
    </>
  );
}

export default async function PlanPage({
  params,
}: {
  readonly params: Promise<{ projectId: string; planId: string }>;
}) {
  const { projectId, planId } = await params;
  return (
    <SectionGuard href="/projects">
      <PlanDetail projectId={projectId} planId={planId} />
    </SectionGuard>
  );
}
