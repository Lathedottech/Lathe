import type { Metadata } from 'next';
import { Page } from '../../../components/shell';
import { EmptyState, PageHeader } from '../../../components/ui';
import { TeamCards } from '../../../components/work/team-cards';
import { orgActions } from '../../../server/members';
import { load } from '../../../server/page-data';
import { workOverview } from '../../../server/work';
import { CreateForm } from '../../_components/forms';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';

export const metadata: Metadata = { title: 'Teams' };

export default async function TeamsPage() {
  const [teams, me] = await Promise.all([load(workOverview), load(orgActions.getMe)]);
  if (!teams.ok) return <LoadError code={teams.code} />;
  const perms = me.ok ? me.value.permissions : [];
  const canCreate = perms.includes('scopes.manage');
  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Team Operations', href: '/overview' },
          { label: 'Teams' },
        ]}
        title="Teams"
        lede="Each team holds its projects. Access to a team covers its projects, unless a project denies it."
      />
      {canCreate && (
        <section className={ui.card} aria-label="New team">
          <CreateForm path="/v1/teams" label="Team name" button="Create team" />
        </section>
      )}
      {teams.value.length === 0 ? (
        <EmptyState
          title="No team you can see yet"
          description={
            canCreate
              ? 'Create the first team above.'
              : 'A manager adds you to a team or project. Until then there is nothing to show here.'
          }
        />
      ) : (
        <TeamCards teams={teams.value} />
      )}
    </Page>
  );
}
