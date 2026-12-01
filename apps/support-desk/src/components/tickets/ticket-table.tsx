import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Ticket } from '../../server/tickets';
import { Table, type Column } from '../ui';
import { shortTime } from './labels';
import { PriorityChip, SlaChip, StatusChip } from './ticket-chips';

/**
 * Ticket list as a table (task P6-05). `assignees` maps a membership id to a name; it is
 * `null` for a viewer who may not read members (a requester), and the column is hidden.
 */
export function TicketTable({
  caption,
  tickets,
  assignees,
  empty,
}: {
  readonly caption: string;
  readonly tickets: readonly Ticket[];
  readonly assignees: ReadonlyMap<string, string> | null;
  readonly empty: ReactNode;
}) {
  const columns: Column<Ticket>[] = [
    {
      key: 'title',
      header: 'Ticket',
      cell: (t) => <Link href={`/tickets/${t.id}`}>{t.title}</Link>,
    },
    { key: 'priority', header: 'Priority', cell: (t) => <PriorityChip priority={t.priority} /> },
  ];
  if (assignees !== null)
    columns.push({
      key: 'assignee',
      header: 'Assignee',
      cell: (t) =>
        t.assigneeMembershipId === null
          ? 'Unassigned'
          : (assignees.get(t.assigneeMembershipId) ?? 'Former member'),
    });
  columns.push(
    { key: 'sla', header: 'SLA', cell: (t) => <SlaChip sla={t.sla} /> },
    { key: 'status', header: 'Status', cell: (t) => <StatusChip status={t.status} /> },
    { key: 'updated', header: 'Updated', align: 'end', cell: (t) => shortTime(t.updatedAt) },
  );
  return (
    <Table caption={caption} columns={columns} rows={tickets} rowKey={(t) => t.id} empty={empty} />
  );
}
