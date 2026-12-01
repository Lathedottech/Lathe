// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ticket } from '../server/tickets';
import type { Sla } from '../sla';

let pathname = '/tickets';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}));

const { AppShell } = await import('./shell/app-shell');
const { TicketTable } = await import('./tickets/ticket-table');
const { StatCard } = await import('./ui/stat-card');

afterEach(() => {
  cleanup();
  pathname = '/tickets';
});

const ORG = '22222222-2222-4222-8222-222222222222';
const MEM = '33333333-3333-4333-8333-333333333333';
const sla: Sla = {
  firstResponse: 'breached',
  resolution: 'on_track',
  overall: 'breached',
  firstResponseDueAt: '2030-01-01T10:00:00.000Z',
  resolutionDueAt: '2030-01-03T10:00:00.000Z',
} as Sla;
const ticket = (over: Partial<Ticket> = {}): Ticket =>
  ({
    id: '44444444-4444-4444-8444-444444444444',
    title: 'VPN access',
    body: '',
    status: 'open',
    priority: 'urgent',
    requesterId: '55555555-5555-4555-8555-555555555555',
    assigneeMembershipId: MEM,
    createdAt: '2030-01-01T09:00:00.000Z',
    updatedAt: '2030-01-01T09:30:00.000Z',
    closedAt: null,
    firstResponseAt: null,
    resolvedAt: null,
    sla,
    ...over,
  }) as Ticket;

const shell = (permissions: string[], activeOrgId: string | null = ORG) =>
  render(
    <AppShell
      user={{ name: 'Ada', email: 'ada@x.test' }}
      memberships={[{ membershipId: MEM, orgId: ORG, orgName: 'Acme', role: 'agent' }]}
      activeOrgId={activeOrgId}
      permissions={permissions}
    >
      page body
    </AppShell>,
  );

describe('AppShell', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Support Desk' });

  it('shows Members only with members.read, and marks the current section', () => {
    shell(['tickets.list']);
    expect(
      within(nav())
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Overview', 'Tickets']);
    expect(within(nav()).getByRole('link', { name: 'Tickets' }).getAttribute('aria-current')).toBe(
      'page',
    );
    cleanup();
    shell(['tickets.list', 'members.read']);
    expect(within(nav()).getByRole('link', { name: 'Members' })).toBeTruthy();
  });

  it('shows the role in the active org, never a plan name', () => {
    shell([]);
    expect(screen.getByTestId('active-role').textContent).toBe('agent');
    expect(screen.queryByText(/enterprise/i)).toBeNull();
  });

  it('without an active org shows no section links', () => {
    shell([], null);
    expect(screen.queryByRole('navigation', { name: 'Support Desk' })).toBeNull();
    expect(screen.queryByTestId('active-role')).toBeNull();
  });
});

describe('TicketTable', () => {
  it('shows the assignee name for staff and hides the column for a requester', () => {
    render(
      <TicketTable
        caption="Tickets"
        tickets={[ticket()]}
        assignees={new Map([[MEM, 'Omar']])}
        empty={<p>none</p>}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Assignee' })).toBeTruthy();
    expect(screen.getByText('Omar')).toBeTruthy();
    cleanup();
    render(<TicketTable caption="Tickets" tickets={[ticket()]} assignees={null} empty={null} />);
    expect(screen.queryByRole('columnheader', { name: 'Assignee' })).toBeNull();
    expect(screen.queryByText(MEM)).toBeNull();
  });

  it('labels state in words: priority, SLA with its next due time, and status', () => {
    render(<TicketTable caption="Tickets" tickets={[ticket()]} assignees={null} empty={null} />);
    const row = screen.getAllByRole('row')[1];
    if (!row) throw new Error('no data row');
    expect(within(row).getByText('Urgent')).toBeTruthy();
    expect(within(row).getByText(/^SLA breached · due /)).toBeTruthy();
    expect(within(row).getByText('Open')).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'VPN access' }).getAttribute('href')).toBe(
      '/tickets/44444444-4444-4444-8444-444444444444',
    );
  });

  it('shows the empty state instead of an empty table', () => {
    render(<TicketTable caption="Tickets" tickets={[]} assignees={null} empty={<p>nothing</p>} />);
    expect(screen.getByText('nothing')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('StatCard', () => {
  it('is a link to the list it counts, with the real number and no trend', () => {
    render(<StatCard label="SLA breached" value={3} href="/tickets?sla=breached" tone="danger" />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/tickets?sla=breached');
    expect(link.textContent).toBe('SLA breached3');
    expect(link.textContent).not.toMatch(/%|↑|↓/);
  });
});
