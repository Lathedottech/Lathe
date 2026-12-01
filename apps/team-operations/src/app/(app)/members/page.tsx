import type { Metadata } from 'next';
import { Page } from '../../../components/shell';
import { Chip, EmptyState, PageHeader, Table, type Column } from '../../../components/ui';
import { authz } from '../../../server/authz';
import { listMembers, orgActions, type Member } from '../../../server/members';
import { load } from '../../../server/page-data';
import { InviteForm, MemberControls } from '../../_components/forms';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';

export const metadata: Metadata = { title: 'Members' };

const ROLE_HELP: Readonly<Record<string, string>> = {
  owner: 'Everything, and manages members',
  manager: 'Creates teams and projects, manages access',
  member: 'Reads every team and project, works on tasks',
  guest: 'Sees only teams or projects opened by a grant',
};

export default async function MembersPage() {
  const [members, me] = await Promise.all([load(listMembers), load(orgActions.getMe)]);
  if (!members.ok) return <LoadError code={members.code} />;
  const perms = me.ok ? me.value.permissions : [];
  const myMembership = me.ok
    ? me.value.memberships.find((m) => m.orgId === me.value.activeOrgId)?.membershipId
    : undefined;
  // The UI hint only. Every change is re-checked by the action, including "no escalation".
  const roles = authz.roles;
  const manage = perms.includes('members.manage');

  const columns: Column<Member>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (m) => (
        <span className={ui.row}>
          <strong>{m.name === '' ? m.email : m.name}</strong>
          {m.membershipId === myMembership && <Chip tone="accent">You</Chip>}
        </span>
      ),
    },
    { key: 'email', header: 'Email', cell: (m) => m.email },
    {
      key: 'role',
      header: 'Org role',
      cell: (m) =>
        manage && m.membershipId !== myMembership ? (
          <MemberControls membershipId={m.membershipId} role={m.role} roles={roles} />
        ) : (
          <span title={ROLE_HELP[m.role]}>{m.role}</span>
        ),
    },
  ];

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Team Operations', href: '/overview' },
          { label: 'Members' },
        ]}
        title="Members"
        lede="Org-wide roles. Access to a single team or project is given there, with a grant."
      />
      {perms.includes('members.invite') && (
        <section className={`${ui.card} ${ui.stack}`} aria-label="Invite">
          <h2>Invite someone</h2>
          <InviteForm roles={roles} />
        </section>
      )}
      <Table
        caption="Members"
        columns={columns}
        rows={members.value}
        rowKey={(m) => m.membershipId}
        empty={<EmptyState title="No members" description="Invite people to work on projects." />}
      />
    </Page>
  );
}
