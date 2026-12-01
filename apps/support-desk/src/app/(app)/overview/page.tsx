import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '../../../components/shell';
import { TicketTable } from '../../../components/tickets/ticket-table';
import { EmptyState, PageHeader, StatCard, StatGrid } from '../../../components/ui';
import { listMembers, orgActions } from '../../../server/members';
import { load } from '../../../server/page-data';
import { listTickets, ticketCounts } from '../../../server/tickets';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';
import { assigneeNames } from '../_components/assignees';

export const metadata: Metadata = { title: 'Overview' };

/**
 * Overview (task P6-05). Every number is a count of tickets the viewer may see, and each
 * card links to the list it counts. Staff also see the SLA queues; requesters see their
 * own tickets only.
 */
export default async function OverviewPage() {
  const me = await load(orgActions.getMe);
  const perms = me.ok ? me.value.permissions : [];
  const staff = perms.includes('tickets.read_all');
  const orgName = me.ok
    ? (me.value.memberships.find((m) => m.orgId === me.value.activeOrgId)?.orgName ?? '')
    : '';
  const [counts, recent, breached, members] = await Promise.all([
    load(ticketCounts),
    load(listTickets, { limit: 5 }),
    staff ? load(listTickets, { limit: 5, sla: 'breached' }) : Promise.resolve(null),
    perms.includes('members.read') ? load(listMembers) : Promise.resolve(null),
  ]);
  if (!counts.ok) return <LoadError code={counts.code} />;
  if (!recent.ok) return <LoadError code={recent.code} />;
  const c = counts.value;
  const names = assigneeNames(members);
  const newTicket = perms.includes('tickets.create') ? (
    <Link className={ui.button} href="/tickets/new">
      New ticket
    </Link>
  ) : undefined;

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Support Desk', href: '/overview' },
          { label: 'Overview' },
        ]}
        title={staff ? 'Support Desk' : 'Your requests'}
        lede={
          staff
            ? `Tickets, SLAs and requests in ${orgName}.`
            : `The tickets you opened in ${orgName}, and where each one stands.`
        }
        action={newTicket}
      />

      <StatGrid label="Ticket counts">
        <StatCard
          label="Open"
          value={c.byStatus.open}
          href="/tickets?status=open"
          hint="Waiting for staff"
        />
        <StatCard
          label="Pending"
          value={c.byStatus.pending}
          href="/tickets?status=pending"
          hint="Waiting for the requester"
        />
        {staff && (
          <>
            <StatCard
              label="SLA breached"
              value={c.slaBreached}
              href="/tickets?sla=breached"
              tone="danger"
              hint="Past a due time"
            />
            <StatCard
              label="SLA at risk"
              value={c.slaAtRisk}
              href="/tickets?sla=at_risk"
              tone="warning"
              hint="Close to a due time"
            />
            <StatCard
              label="Assigned to me"
              value={c.assignedToMe}
              href="/tickets?assignee=me"
              hint="Your queue"
            />
          </>
        )}
        <StatCard
          label="Resolved"
          value={c.byStatus.resolved}
          href="/tickets?status=resolved"
          hint={`${String(c.byStatus.closed)} closed`}
        />
      </StatGrid>

      {staff && breached?.ok && (
        <section className={ui.stack} aria-labelledby="attention">
          <div className={ui.row}>
            <h2 id="attention">Needs attention</h2>
            {c.slaBreached > 0 && <Link href="/tickets?sla=breached">View all breached</Link>}
          </div>
          <TicketTable
            caption="Tickets past their SLA"
            tickets={breached.value.items}
            assignees={names}
            empty={
              <EmptyState
                title="No breached tickets"
                description="Every open ticket is within its first response and resolution times."
              />
            }
          />
        </section>
      )}

      <section className={ui.stack} aria-labelledby="recent">
        <div className={ui.row}>
          <h2 id="recent">{staff ? 'Latest tickets' : 'Your latest tickets'}</h2>
          {c.total > 0 && <Link href="/tickets">View all {c.total}</Link>}
        </div>
        <TicketTable
          caption={staff ? 'Latest tickets' : 'Your latest tickets'}
          tickets={recent.value.items}
          assignees={names}
          empty={
            <EmptyState
              title="No tickets yet"
              description={
                staff
                  ? 'Tickets appear here when someone in the organization opens one.'
                  : 'Open a ticket when you need help. You can follow every reply here.'
              }
              action={newTicket}
            />
          }
        />
      </section>
    </Page>
  );
}
