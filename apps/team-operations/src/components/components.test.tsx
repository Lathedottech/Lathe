// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OverviewTeam, Task } from '../server/work';

let pathname = '/teams';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}));

const { AppShell } = await import('./shell/app-shell');
const { TaskBoard } = await import('./work/task-board');
const { TeamCards } = await import('./work/team-cards');
const { ProjectTable } = await import('./work/project-table');
const { sumCounts } = await import('./work/labels');

/** The value, or a failed test when it is missing. */
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

afterEach(() => {
  cleanup();
  pathname = '/teams';
});

const ORG = '22222222-2222-4222-8222-222222222222';
const MEM = '33333333-3333-4333-8333-333333333333';
const PROJECT = '44444444-4444-4444-8444-444444444444';
const TEAM = '55555555-5555-4555-8555-555555555555';
const task = (
  id: string,
  title: string,
  status: Task['status'],
  assignee: string | null,
): Task => ({
  id,
  projectId: PROJECT,
  title,
  body: '',
  status,
  assigneeMembershipId: assignee,
  createdAt: '2030-01-01T09:00:00.000Z',
  updatedAt: '2030-01-01T09:00:00.000Z',
});

const shell = (permissions: string[], role = 'member', activeOrgId: string | null = ORG) =>
  render(
    <AppShell
      user={{ name: 'Ada', email: 'ada@x.test' }}
      memberships={[{ membershipId: MEM, orgId: ORG, orgName: 'Acme', role }]}
      activeOrgId={activeOrgId}
      permissions={permissions}
    >
      body
    </AppShell>,
  );

describe('AppShell', () => {
  const nav = () => screen.getByRole('navigation', { name: 'Team Operations' });

  it('shows Members only with members.read, marks the current section, shows the role', () => {
    shell(['scopes.read'], 'guest');
    expect(
      within(nav())
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Overview', 'Teams']);
    expect(within(nav()).getByRole('link', { name: 'Teams' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByTestId('active-role').textContent).toBe('guest');
    cleanup();
    shell(['scopes.read', 'members.read']);
    expect(within(nav()).getByRole('link', { name: 'Members' })).toBeTruthy();
  });

  it('without an active org shows no section links', () => {
    shell([], 'member', null);
    expect(screen.queryByRole('navigation', { name: 'Team Operations' })).toBeNull();
  });
});

describe('TaskBoard', () => {
  const tasks = [
    task('a0000000-0000-4000-8000-000000000001', 'Write docs', 'todo', MEM),
    task('a0000000-0000-4000-8000-000000000002', 'Fix login', 'doing', null),
    task('a0000000-0000-4000-8000-000000000003', 'Ship v1', 'done', MEM),
  ];

  it('puts each task in the column of its state, with the count in the heading', () => {
    render(<TaskBoard tasks={tasks} assignees={new Map([[MEM, 'Omar']])} controls={() => null} />);
    for (const [column, title] of [
      ['To do', 'Write docs'],
      ['In progress', 'Fix login'],
      ['Done', 'Ship v1'],
    ] as const) {
      const region = screen.getByRole('region', { name: column });
      expect(within(region).getByText(title)).toBeTruthy();
      expect(within(region).getByText('1')).toBeTruthy();
    }
    expect(screen.getAllByText('Omar')).toHaveLength(2);
    expect(screen.getByText('Unassigned')).toBeTruthy();
  });

  it('shows no assignee line when members cannot be read, and an empty column says so', () => {
    render(<TaskBoard tasks={[must(tasks[0])]} assignees={null} controls={() => null} />);
    expect(screen.queryByText('Unassigned')).toBeNull();
    expect(screen.queryByText(MEM)).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Done' })).getByText('No tasks here.'),
    ).toBeTruthy();
  });
});

describe('team cards and project table', () => {
  const teams: OverviewTeam[] = [
    {
      id: TEAM,
      name: 'Platform',
      createdAt: '2030-01-01T09:00:00.000Z',
      projects: [
        {
          id: PROJECT,
          teamId: TEAM,
          name: 'API',
          createdAt: '',
          tasks: { todo: 2, doing: 1, done: 4 },
        },
        {
          id: 'b0000000-0000-4000-8000-000000000001',
          teamId: TEAM,
          name: 'Secret',
          createdAt: '',
          tasks: null,
        },
      ],
    },
  ];

  it('counts open tasks only where the viewer may list them', () => {
    expect(sumCounts(must(teams[0]).projects.map((p) => p.tasks))).toEqual({
      todo: 2,
      doing: 1,
      done: 4,
    });
    render(<TeamCards teams={teams} />);
    const card = screen.getByRole('link', { name: /Platform/ });
    expect(card.getAttribute('href')).toBe(`/teams/${TEAM}`);
    expect(card.textContent).toContain('2 projects · 3 open tasks');
  });

  it('shows real counts per state, a dash without task access, and no percentages', () => {
    render(
      <ProjectTable
        caption="Projects"
        projects={must(teams[0]).projects.map((p) => ({ ...p, teamName: 'Platform' }))}
        showTeam
        empty={null}
      />,
    );
    const [, api, secret] = screen.getAllByRole('row');
    expect(
      within(must(api))
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['API', 'Platform', '2', '1', '4']);
    expect(
      within(must(secret))
        .getAllByRole('cell')
        .slice(2)
        .map((c) => c.textContent),
    ).toEqual(['–', '–', '–']);
    expect(document.body.textContent).not.toMatch(/%/);
  });
});
