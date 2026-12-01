import type { Metadata } from 'next';
import { Page } from '../../../../components/shell';
import { EmptyState, PageHeader } from '../../../../components/ui';
import { ProjectTable } from '../../../../components/work/project-table';
import { load } from '../../../../server/page-data';
import { getTeam, workOverview } from '../../../../server/work';
import { CreateForm } from '../../../_components/forms';
import ui from '../../../_components/ui.module.css';
import { LoadError } from '../../_components/load-error';

export const metadata: Metadata = { title: 'Team' };

export default async function TeamPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  // getTeam decides access (404 or 403); the overview only adds the task counts.
  const [team, overview] = await Promise.all([load(getTeam, { teamId }), load(workOverview)]);
  if (!team.ok)
    return <LoadError code={team.code === 'validation_failed' ? 'not_found' : team.code} />;
  const t = team.value;
  const counted = overview.ok ? overview.value.find((x) => x.id === t.id) : undefined;
  const projects = t.projects.map((p) => ({
    ...p,
    teamName: t.name,
    tasks: counted?.projects.find((x) => x.id === p.id)?.tasks ?? null,
  }));
  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Team Operations', href: '/overview' },
          { label: 'Teams', href: '/teams' },
          { label: t.name },
        ]}
        title={t.name}
        lede="Projects in this team that you can see, with their tasks by state."
      />
      {t.canManage && (
        <section className={ui.card} aria-label="New project">
          <CreateForm
            path={`/v1/teams/${encodeURIComponent(t.id)}/projects`}
            label="Project name"
            button="Create project"
          />
        </section>
      )}
      <section className={ui.stack} aria-labelledby="projects">
        <h2 id="projects">Projects</h2>
        <ProjectTable
          caption={`Projects of ${t.name}`}
          projects={projects}
          showTeam={false}
          empty={
            <EmptyState
              title="No project you can see in this team"
              description={
                t.canManage
                  ? 'Create the first project above.'
                  : 'A manager creates projects here and can give you access.'
              }
            />
          }
        />
      </section>
    </Page>
  );
}
