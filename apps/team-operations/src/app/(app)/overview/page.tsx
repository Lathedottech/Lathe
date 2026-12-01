import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '../../../components/shell';
import { openTasks, sumCounts } from '../../../components/work/labels';
import { ProjectTable } from '../../../components/work/project-table';
import { TeamCards } from '../../../components/work/team-cards';
import { EmptyState, PageHeader, StatCard, StatGrid } from '../../../components/ui';
import { orgActions } from '../../../server/members';
import { load } from '../../../server/page-data';
import { workOverview } from '../../../server/work';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';

export const metadata: Metadata = { title: 'Overview' };

/**
 * Overview (task P7-04). Every number counts teams, projects and tasks the viewer may see
 * under the scope rules (P7-01): a guest sees only what a grant opens, and a deny hides a
 * project here as it does everywhere else.
 */
export default async function OverviewPage() {
  const [overview, me] = await Promise.all([load(workOverview), load(orgActions.getMe)]);
  if (!overview.ok) return <LoadError code={overview.code} />;
  const perms = me.ok ? me.value.permissions : [];
  const orgName = me.ok
    ? (me.value.memberships.find((m) => m.orgId === me.value.activeOrgId)?.orgName ?? '')
    : '';
  const teams = overview.value;
  const projects = teams.flatMap((t) => t.projects.map((p) => ({ ...p, teamName: t.name })));
  const counts = sumCounts(projects.map((p) => p.tasks));
  const canCreateTeam = perms.includes('scopes.manage');

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Team Operations', href: '/overview' },
          { label: 'Overview' },
        ]}
        title="Team Operations"
        lede={`Teams, projects and work in ${orgName}.`}
        action={
          canCreateTeam ? (
            <Link className={ui.button} href="/teams">
              New team
            </Link>
          ) : undefined
        }
      />

      <StatGrid label="Work counts">
        <StatCard label="Teams" value={teams.length} href="/teams" hint="You can see" />
        <StatCard
          label="Projects"
          value={projects.length}
          href="/teams"
          hint="Across those teams"
        />
        <StatCard label="To do" value={counts.todo} href="#projects" hint="Not started" />
        <StatCard
          label="In progress"
          value={counts.doing}
          href="#projects"
          hint="Being worked on"
        />
        <StatCard
          label="Done"
          value={counts.done}
          href="#projects"
          hint={`${String(openTasks(counts))} still open`}
        />
      </StatGrid>

      <section className={ui.stack} aria-labelledby="teams">
        <div className={ui.row}>
          <h2 id="teams">Teams</h2>
          {teams.length > 0 && <Link href="/teams">View all</Link>}
        </div>
        {teams.length === 0 ? (
          <EmptyState
            title="No team you can see yet"
            description={
              canCreateTeam
                ? 'Create the first team, then add its projects.'
                : 'A manager adds you to a team or project. Until then there is nothing to show here.'
            }
          />
        ) : (
          <TeamCards teams={teams} />
        )}
      </section>

      <section className={ui.stack} aria-labelledby="projects-title" id="projects">
        <h2 id="projects-title">Projects</h2>
        <ProjectTable
          caption="Projects and their tasks"
          projects={projects}
          showTeam
          empty={
            <EmptyState
              title="No projects yet"
              description="Projects live inside a team. Open a team to add one."
            />
          }
        />
      </section>
    </Page>
  );
}
