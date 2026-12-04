import type { Metadata } from 'next';
import { Dashboard } from '../../../components/dashboard/dashboard';
import { FailureState, PageHeader, SectionGuard } from '../../../components/shell';
import { engineGet } from '../../../lib/engine';
import { engineContext, requireSession } from '../../../lib/engine-server';

export const metadata: Metadata = { title: 'Overview' };

/**
 * Factory dashboard. Reads `GET /v1/overview` (counts and recent runs of the active org) and,
 * when the role allows it, `GET /v1/projects`. Every value on the page is Engine data.
 */
async function OverviewBody() {
  const ctx = await engineContext();
  const session = await requireSession();
  const permissions = session.ok ? session.me.permissions : [];
  const [overview, projects] = await Promise.all([
    engineGet(ctx, 'getOverview'),
    permissions.includes('projects.read')
      ? engineGet(ctx, 'listProjects', {}, { limit: '4' })
      : Promise.resolve(null),
  ]);
  if (!overview.ok) return <FailureState failure={overview} />;
  return (
    <Dashboard
      overview={overview.data}
      projects={projects !== null && projects.ok ? projects.data.items : null}
      canCreate={permissions.includes('projects.create')}
    />
  );
}

export default function OverviewPage() {
  return (
    <SectionGuard href="/overview">
      <PageHeader
        title="Workspace"
        lede="Your factory runs, approvals and verifications in one place."
      />
      <OverviewBody />
    </SectionGuard>
  );
}
