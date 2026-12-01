import type { Metadata } from 'next';
import { OverviewView, overviewGhostLine } from '../../../components/overview';
import { PageHeader, SectionGuard } from '../../../components/shell';
import { appLinks } from '../../../components/shell/app-links';
import { engineGet, type EngineContext, type EngineFailure } from '../../../lib/engine';
import { engineContext, requireSession } from '../../../lib/engine-server';

export const metadata: Metadata = { title: 'Workspace' };

/** At most this many projects are read to count specifications. More means the count is not shown. */
const SPEC_COUNT_PROJECT_LIMIT = 20;

const failureText = (f: EngineFailure): string => {
  switch (f.kind) {
    case 'unauthenticated':
      return 'Signed out.';
    case 'forbidden':
      return 'Your role cannot read this.';
    case 'not_found':
      return 'The Engine does not provide this count yet.';
    case 'error':
      return 'The Engine did not answer.';
    default: {
      const exhaustive: never = f;
      return exhaustive;
    }
  }
};

/** Specifications across all projects, only when every page of every list was read. */
async function countSpecifications(
  ctx: EngineContext,
  permissions: readonly string[],
): Promise<{ count: number | null; note: string; singleProjectId: string | null }> {
  if (!permissions.includes('projects.read') || !permissions.includes('specs.read'))
    return { count: null, note: 'Your role cannot list specifications.', singleProjectId: null };
  const projects = await engineGet(ctx, 'listProjects', {}, { limit: '100' });
  if (!projects.ok) return { count: null, note: failureText(projects), singleProjectId: null };
  const items = projects.data.items;
  const single = items.length === 1 ? (items[0]?.id ?? null) : null;
  if (projects.data.nextCursor !== null || items.length > SPEC_COUNT_PROJECT_LIMIT)
    return { count: null, note: 'Open Specifications for the full list.', singleProjectId: single };
  const lists = await Promise.all(
    items.map((p) => engineGet(ctx, 'listSpecs', { projectId: p.id }, { limit: '100' })),
  );
  let count = 0;
  for (const l of lists) {
    if (!l.ok) return { count: null, note: failureText(l), singleProjectId: single };
    if (l.data.nextCursor !== null)
      return {
        count: null,
        note: 'Open Specifications for the full list.',
        singleProjectId: single,
      };
    count += l.data.items.length;
  }
  return { count, note: '', singleProjectId: single };
}

async function OverviewData() {
  const session = await requireSession();
  if (!session.ok) return null;
  const ctx = await engineContext();
  const [overview, specs] = await Promise.all([
    engineGet(ctx, 'getOverview'),
    countSpecifications(ctx, session.me.permissions),
  ]);
  // A hint only: the Engine checks `specs.submit` on the request.
  const canSubmit = session.me.permissions.includes('specs.submit');
  const submitHref = !canSubmit
    ? null
    : specs.singleProjectId !== null
      ? `/projects/${encodeURIComponent(specs.singleProjectId)}`
      : '/projects';
  return (
    <>
      <PageHeader
        title="Workspace"
        lede="Your application factory, specifications and runs in one place."
        hint={overviewGhostLine(overview.ok ? overview.data : null)}
      />
      <OverviewView
        overview={overview.ok ? overview.data : null}
        unavailable={overview.ok ? '' : failureText(overview)}
        specifications={specs.count}
        specificationsNote={specs.note}
        submitHref={submitHref}
        apps={appLinks()}
      />
    </>
  );
}

export default function OverviewPage() {
  return (
    <SectionGuard href="/overview">
      <OverviewData />
    </SectionGuard>
  );
}
