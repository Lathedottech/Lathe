import type { FilterTab } from '../ui';

/**
 * Ticket list filters (task P6-05): one active filter at a time, read from the URL.
 * Unknown values fall back to "all" and are never passed to the action.
 */
export type TicketFilter =
  | { readonly key: 'all' }
  | { readonly key: 'open' | 'pending' | 'resolved' | 'closed'; readonly status: string }
  | { readonly key: 'mine' }
  | { readonly key: 'breached' | 'at_risk' };

const STATUSES = ['open', 'pending', 'resolved', 'closed'] as const;

export function parseTicketFilter(
  query: { readonly status?: unknown; readonly assignee?: unknown; readonly sla?: unknown },
  staff: boolean,
): TicketFilter {
  const status = STATUSES.find((s) => s === query.status);
  if (status !== undefined) return { key: status, status };
  // Staff work queues. A requester never gets them, even by URL.
  if (staff && query.assignee === 'me') return { key: 'mine' };
  if (staff && (query.sla === 'breached' || query.sla === 'at_risk')) return { key: query.sla };
  return { key: 'all' };
}

/** Input for `listTickets`. */
export function filterInput(filter: TicketFilter): Record<string, string> {
  switch (filter.key) {
    case 'all':
      return {};
    case 'mine':
      return { assignee: 'me' };
    case 'breached':
    case 'at_risk':
      return { sla: filter.key };
    default:
      return { status: filter.status };
  }
}

/** URL of the list for a filter, plus an optional page cursor. */
export function filterHref(filter: TicketFilter, cursor?: string): string {
  const params = new URLSearchParams(filterInput(filter));
  if (cursor !== undefined) params.set('cursor', cursor);
  const q = params.toString();
  return q === '' ? '/tickets' : `/tickets?${q}`;
}

export function filterTabs(staff: boolean): FilterTab[] {
  const tabs: TicketFilter[] = [
    { key: 'all' },
    ...STATUSES.map((s) => ({ key: s, status: s })),
    ...(staff ? ([{ key: 'mine' }, { key: 'breached' }, { key: 'at_risk' }] as const) : []),
  ];
  const label: Record<TicketFilter['key'], string> = {
    all: 'All',
    open: 'Open',
    pending: 'Pending',
    resolved: 'Resolved',
    closed: 'Closed',
    mine: 'Assigned to me',
    breached: 'SLA breached',
    at_risk: 'SLA at risk',
  };
  return tabs.map((f) => ({ key: f.key, label: label[f.key], href: filterHref(f) }));
}
