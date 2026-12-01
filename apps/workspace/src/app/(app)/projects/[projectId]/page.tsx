import type { Metadata } from 'next';
import { FAULT_LABEL, type Run, type Spec } from '@lathe/shared-contracts';
import { CreateRunForm, SubmitSpecForm } from '../../../../components/project';
import project from '../../../../components/project/project.module.css';
import { FailureState, PageHeader, SectionGuard } from '../../../../components/shell';
import { Badge, Card, EmptyState, StatusChip, Table, type Column } from '../../../../components/ui';
import { engineGet } from '../../../../lib/engine';
import { engineContext, requireSession } from '../../../../lib/engine-server';
import { runnableSpecs, shortHash } from '../../../../lib/project-view';

export const metadata: Metadata = { title: 'Project' };

const when = (iso: string) => new Date(iso).toLocaleString('en');

function specColumns(projectId: string): readonly Column<Spec>[] {
  return [
    {
      key: 'title',
      header: 'Title',
      cell: (s) => (
        <a href={`/projects/${encodeURIComponent(projectId)}/specs/${encodeURIComponent(s.id)}`}>
          {s.title}
        </a>
      ),
    },
    { key: 'version', header: 'Version', cell: (s) => `v${s.version}` },
    { key: 'status', header: 'Status', cell: (s) => <Badge>{s.status}</Badge> },
    { key: 'hash', header: 'Content hash', cell: (s) => <code>{shortHash(s.contentSha256)}</code> },
    { key: 'created', header: 'Submitted', cell: (s) => when(s.createdAt) },
  ];
}

function runColumns(projectId: string, specs: ReadonlyMap<string, Spec>): readonly Column<Run>[] {
  return [
    {
      key: 'id',
      header: 'Run',
      cell: (r) => (
        <a href={`/runs/${encodeURIComponent(r.id)}`}>
          <code>{r.id.slice(0, 8)}</code>
        </a>
      ),
    },
    {
      key: 'spec',
      header: 'Specification',
      cell: (r) => {
        const s = specs.get(r.specId);
        return s ? `${s.title} (v${s.version})` : 'Unknown';
      },
    },
    { key: 'state', header: 'State', cell: (r) => <StatusChip status={r.state} /> },
    {
      key: 'mode',
      header: 'Mode',
      cell: (r) =>
        r.faultInjection !== null ? (
          <span className={project.fault}>
            Demo, {r.faultInjection} ({FAULT_LABEL})
          </span>
        ) : r.demo ? (
          'Demo'
        ) : (
          'Standard'
        ),
    },
    { key: 'repairs', header: 'Repairs', cell: (r) => `${r.repairAttempts} of 3` },
    {
      key: 'plan',
      header: 'Plan',
      cell: (r) =>
        r.planId === null ? (
          'Not planned yet'
        ) : (
          <a
            href={`/projects/${encodeURIComponent(projectId)}/plans/${encodeURIComponent(r.planId)}`}
          >
            Review plan
          </a>
        ),
    },
    { key: 'updated', header: 'Updated', cell: (r) => when(r.updatedAt) },
  ];
}

async function ProjectDetail({ projectId }: { readonly projectId: string }) {
  const ctx = await engineContext();
  const [p, specs, runs, session] = await Promise.all([
    engineGet(ctx, 'getProject', { projectId }),
    engineGet(ctx, 'listSpecs', { projectId }, { limit: '100' }),
    engineGet(ctx, 'listRuns', { projectId }, { limit: '100' }),
    requireSession(),
  ]);
  if (!p.ok) return <FailureState failure={p} />;
  // UI hints only: the Engine checks each permission on its own request.
  const permissions = session.ok ? session.me.permissions : [];
  const specById = new Map((specs.ok ? specs.data.items : []).map((s) => [s.id, s]));

  return (
    <>
      <PageHeader title={p.data.name} lede={`Builds into apps/${p.data.targetApp}`} />
      <Card title="Repository" level={2}>
        <p>
          {p.data.repository
            ? `${p.data.repository.owner}/${p.data.repository.name}`
            : 'No repository connected. Delivery opens no pull request until one is set.'}
        </p>
      </Card>

      <Card title="Specifications" level={2}>
        {specs.ok ? (
          <Table
            caption="Specifications of this project"
            columns={specColumns(projectId)}
            rows={specs.data.items}
            rowKey={(s) => s.id}
            empty={
              <EmptyState
                title="No specification yet"
                description="Submit a specification to describe what Lathe should build."
              />
            }
          />
        ) : (
          <FailureState failure={specs} />
        )}
      </Card>
      {permissions.includes('specs.submit') && (
        <Card title="Submit a specification" level={2}>
          <SubmitSpecForm projectId={projectId} />
        </Card>
      )}

      <Card title="Factory runs" level={2}>
        {runs.ok ? (
          <Table
            caption="Factory runs of this project"
            columns={runColumns(projectId, specById)}
            rows={runs.data.items}
            rowKey={(r) => r.id}
            empty={
              <EmptyState
                title="No runs yet"
                description="Approve a specification, then start a run from it."
              />
            }
          />
        ) : (
          <FailureState failure={runs} />
        )}
      </Card>
      {permissions.includes('runs.create') && specs.ok && (
        <Card title="Start a run" level={2}>
          <CreateRunForm
            projectId={projectId}
            specs={runnableSpecs(specs.data.items).map((s) => ({
              id: s.id,
              title: s.title,
              version: s.version,
            }))}
          />
        </Card>
      )}
    </>
  );
}

export default async function ProjectPage({
  params,
}: {
  readonly params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <SectionGuard href="/projects">
      <ProjectDetail projectId={projectId} />
    </SectionGuard>
  );
}
