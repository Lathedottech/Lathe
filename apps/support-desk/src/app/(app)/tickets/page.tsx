import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '../../../components/shell';
import {
  filterHref,
  filterInput,
  filterTabs,
  parseTicketFilter,
} from '../../../components/tickets/filters';
import { TicketTable } from '../../../components/tickets/ticket-table';
import { EmptyState, FilterTabs, PageHeader } from '../../../components/ui';
import { listMembers, orgActions } from '../../../server/members';
import { load } from '../../../server/page-data';
import { listTickets } from '../../../server/tickets';
import ui from '../../_components/ui.module.css';
import { LoadError } from '../_components/load-error';
import { assigneeNames } from '../_components/assignees';

export const metadata: Metadata = { title: 'Tickets' };

const one = (v: string | string[] | undefined): string | undefined =>
  typeof v === 'string' ? v : undefined;

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const me = await load(orgActions.getMe);
  const perms = me.ok ? me.value.permissions : [];
  const staff = perms.includes('tickets.read_all');
  const filter = parseTicketFilter(
    { status: one(query['status']), assignee: one(query['assignee']), sla: one(query['sla']) },
    staff,
  );
  const cursor = one(query['cursor']);
  const input = { ...filterInput(filter), ...(cursor === undefined ? {} : { cursor }) };
  const [page, members] = await Promise.all([
    load(listTickets, input),
    perms.includes('members.read') ? load(listMembers) : Promise.resolve(null),
  ]);
  if (!page.ok) return <LoadError code={page.code} />;
  const canCreate = perms.includes('tickets.create');
  const title = staff ? 'Tickets' : 'My tickets';

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Lathe' },
          { label: 'Support Desk', href: '/overview' },
          { label: title },
        ]}
        title={title}
        lede={
          staff
            ? 'Every ticket in the organization. Open one to reply, assign or change its status.'
            : 'Tickets you opened. Open one to read replies and answer.'
        }
        action={
          canCreate ? (
            <Link className={ui.button} href="/tickets/new">
              New ticket
            </Link>
          ) : undefined
        }
      />
      <FilterTabs label="Filter tickets" tabs={filterTabs(staff)} current={filter.key} />
      <TicketTable
        caption={title}
        tickets={page.value.items}
        assignees={assigneeNames(members)}
        empty={
          <EmptyState
            title={filter.key === 'all' ? 'No tickets yet' : 'Nothing matches this filter'}
            description={
              filter.key === 'all'
                ? 'Opened tickets show up here with their priority, SLA and status.'
                : 'Try another filter, or show all tickets.'
            }
            action={
              filter.key === 'all' ? (
                canCreate ? (
                  <Link className={ui.button} href="/tickets/new">
                    New ticket
                  </Link>
                ) : undefined
              ) : (
                <Link href="/tickets">Show all tickets</Link>
              )
            }
          />
        }
      />
      {page.value.nextCursor && (
        <Link href={filterHref(filter, page.value.nextCursor)}>Older tickets</Link>
      )}
    </Page>
  );
}
