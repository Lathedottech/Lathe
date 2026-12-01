import type { Metadata } from 'next';
import { Page } from '../../../../components/shell';
import { shortTime } from '../../../../components/tickets/labels';
import { PriorityChip, SlaChip, StatusChip } from '../../../../components/tickets/ticket-chips';
import layout from '../../../../components/tickets/ticket-page.module.css';
import { Chip, EmptyState, PageHeader } from '../../../../components/ui';
import { canWorkTickets } from '../../../../server/authz';
import { listMembers, orgActions } from '../../../../server/members';
import { load } from '../../../../server/page-data';
import { getTicket, listComments } from '../../../../server/tickets';
import { CommentForm, TicketControls } from '../../../_components/forms';
import ui from '../../../_components/ui.module.css';
import { assigneeNames } from '../../_components/assignees';
import { LoadError } from '../../_components/load-error';
import { SlaDetail } from '../../_components/sla-badge';

export const metadata: Metadata = { title: 'Ticket' };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [ticket, comments, me] = await Promise.all([
    load(getTicket, { id }),
    load(listComments, { id }),
    load(orgActions.getMe),
  ]);
  if (!ticket.ok) {
    return <LoadError code={ticket.code === 'validation_failed' ? 'not_found' : ticket.code} />;
  }
  const perms = me.ok ? me.value.permissions : [];
  const staff = perms.includes('tickets.read_all');
  const t = ticket.value;
  const members = perms.includes('members.read') ? await load(listMembers) : null;
  const names = assigneeNames(members);
  const assignees =
    members?.ok === true
      ? members.value
          .filter((m) => canWorkTickets(m.role))
          .map((m) => ({ membershipId: m.membershipId, name: m.name }))
      : [];
  const assignee =
    t.assigneeMembershipId === null
      ? 'Not assigned yet'
      : names === null
        ? 'A support agent'
        : (names.get(t.assigneeMembershipId) ?? 'Former member');

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Support Desk', href: '/overview' },
          { label: staff ? 'Tickets' : 'My tickets', href: '/tickets' },
          { label: t.title },
        ]}
        title={t.title}
      />
      <div className={ui.row} role="group" aria-label="Ticket state">
        <StatusChip status={t.status} />
        <PriorityChip priority={t.priority} />
        <SlaChip sla={t.sla} />
      </div>

      <div className={layout.grid}>
        <div className={layout.main}>
          <section className={`${ui.card} ${ui.stack}`} aria-label="Description">
            <h2 className={layout.sectionTitle}>Description</h2>
            {t.body ? (
              <p className={layout.body}>{t.body}</p>
            ) : (
              <p className={ui.muted}>No description was given.</p>
            )}
          </section>

          <section className={ui.stack} aria-label="Conversation">
            <h2 className={layout.sectionTitle}>Conversation</h2>
            {comments.ok && comments.value.length > 0 ? (
              <ol className={ui.list}>
                {comments.value.map((c) => (
                  <li key={c.id} className={`${ui.card} ${c.internal ? layout.internal : ''}`}>
                    <p className={layout.meta}>
                      <strong>{c.authorName}</strong>
                      {c.internal && <Chip tone="accent">Internal note</Chip>}
                      <span className={ui.muted}>{shortTime(c.createdAt)}</span>
                    </p>
                    <p className={layout.body}>{c.body}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                title="No replies yet"
                description={
                  staff
                    ? 'The first public reply from staff counts as the first response for the SLA.'
                    : 'The support team will answer here. You can add details below.'
                }
              />
            )}
            {t.status === 'closed' ? (
              <p className={ui.muted}>This ticket is closed. Reopen it to reply.</p>
            ) : (
              perms.includes('comments.create') && (
                <section className={ui.card} aria-label="Add a reply">
                  <CommentForm id={t.id} canInternal={perms.includes('comments.internal')} />
                </section>
              )
            )}
          </section>
        </div>

        <aside className={layout.side}>
          <section className={`${ui.card} ${ui.stack}`} aria-label="Details">
            <h2 className={layout.sectionTitle}>Details</h2>
            <dl className={layout.facts}>
              <dt>Assignee</dt>
              <dd>{assignee}</dd>
              <dt>Opened</dt>
              <dd>{shortTime(t.createdAt)}</dd>
              <dt>Updated</dt>
              <dd>{shortTime(t.updatedAt)}</dd>
            </dl>
            <h3 className={layout.sectionTitle}>SLA</h3>
            <SlaDetail sla={t.sla} />
          </section>
          {perms.includes('tickets.triage') && (
            <section className={`${ui.card} ${ui.stack}`} aria-label="Ticket controls">
              <h2 className={layout.sectionTitle}>Manage</h2>
              <TicketControls
                id={t.id}
                status={t.status}
                priority={t.priority}
                assigneeMembershipId={t.assigneeMembershipId}
                assignees={assignees}
              />
            </section>
          )}
        </aside>
      </div>
    </Page>
  );
}
