import type { Metadata } from 'next';
import { Page } from '../../../components/shell';
import { shortTime } from '../../../components/tickets/labels';
import { Chip, EmptyState, PageHeader, Table, type Column } from '../../../components/ui';
import { authz } from '../../../server/authz';
import { listMembers, orgActions, type Member } from '../../../server/members';
import { load } from '../../../server/page-data';
import { InviteForm, MemberControls } from '../../_components/forms';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';

export const metadata: Metadata = { title: 'Members' };

const ROLE_HELP: Readonly<Record<string, string>> = {
  owner: 'Manages members and roles',
  admin: 'Works tickets and invites people',
  agent: 'Sees and works every ticket',
  requester: 'Opens tickets and sees only their own',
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
      header: 'Role',
      cell: (m) =>
        manage && m.membershipId !== myMembership ? (
          <MemberControls membershipId={m.membershipId} role={m.role} roles={roles} />
        ) : (
          <span title={ROLE_HELP[m.role]}>{m.role}</span>
        ),
    },
    { key: 'joined', header: 'Joined', align: 'end', cell: (m) => shortTime(m.joinedAt) },
  ];

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Support Desk', href: '/overview' },
          { label: 'Members' },
        ]}
        title="Members"
        lede="People in this organization and their roles. Requesters only see tickets they opened."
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
        empty={<EmptyState title="No members" description="Invite people to work tickets." />}
      />
    </Page>
  );
}
