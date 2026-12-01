import type { Metadata } from 'next';
import { DecisionPanel, SubmitSpecForm } from '../../../../../../components/project';
import project from '../../../../../../components/project/project.module.css';
import { FailureState, PageHeader, SectionGuard } from '../../../../../../components/shell';
import { Badge, Card, CodeBlock, ErrorState } from '../../../../../../components/ui';
import { engineGet } from '../../../../../../lib/engine';
import { engineContext, requireSession } from '../../../../../../lib/engine-server';
import { decisionAvailability } from '../../../../../../lib/project-view';

export const metadata: Metadata = { title: 'Specification' };

async function SpecDetail({
  projectId,
  specId,
}: {
  readonly projectId: string;
  readonly specId: string;
}) {
  const [r, session] = await Promise.all([
    engineGet(await engineContext(), 'getSpec', { specId }),
    requireSession(),
  ]);
  if (!r.ok) return <FailureState failure={r} />;
  const spec = r.data;
  // A specification of another project is reported the same way as a missing one.
  if (spec.projectId !== projectId)
    return <ErrorState title="Not found" message="Specification not found." />;
  const permissions = session.ok ? session.me.permissions : [];
  const back = `/projects/${encodeURIComponent(projectId)}`;

  return (
    <>
      <PageHeader title={spec.title} lede={`Specification version ${spec.version}`} />
      <p>
        <a href={back}>Back to the project</a>
      </p>

      <Card title="Details" level={2}>
        <dl className={project.meta}>
          <dt>Status</dt>
          <dd>
            <Badge>{spec.status}</Badge>
          </dd>
          <dt>Submitted</dt>
          <dd>{new Date(spec.createdAt).toLocaleString('en')}</dd>
          <dt>Content hash</dt>
          <dd>
            <code>{spec.contentSha256}</code>
          </dd>
        </dl>
        {spec.status === 'superseded' && (
          <p className={project.banner}>
            A newer version replaced this specification. Its approval no longer applies, and a plan
            made from it needs approving again.
          </p>
        )}
      </Card>

      <Card title="Content" level={2}>
        <CodeBlock label="Specification text (Markdown, shown as plain text)" text={spec.body} />
      </Card>

      {/* Always rendered, like the plan page: after a decision the panel keeps its confirmation
          and then says why it is closed, instead of vanishing when the status changes. */}
      <Card title="Decision" level={2}>
        <DecisionPanel
          kind="spec"
          subjectId={spec.id}
          contentSha256={spec.contentSha256}
          availability={decisionAvailability('spec', spec.status, permissions)}
        />
      </Card>

      {spec.status !== 'superseded' && permissions.includes('specs.submit') && (
        <Card title="Edit this specification" level={2}>
          <SubmitSpecForm
            projectId={projectId}
            supersedes={{
              id: spec.id,
              version: spec.version,
              title: spec.title,
              body: spec.body,
            }}
          />
        </Card>
      )}
    </>
  );
}

export default async function SpecPage({
  params,
}: {
  readonly params: Promise<{ projectId: string; specId: string }>;
}) {
  const { projectId, specId } = await params;
  return (
    <SectionGuard href="/projects">
      <SpecDetail projectId={projectId} specId={specId} />
    </SectionGuard>
  );
}
