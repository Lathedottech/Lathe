import { cleanup, render, screen, within } from '@testing-library/react';
import type { Overview } from '@lathe/shared-contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { appLinks, safeAppUrl } from '../shell/app-links';
import { OverviewView, type OverviewViewProps } from './overview';
import { overviewGhostLine, stepOfState } from './pipeline';

afterEach(cleanup);

const RUN = '11111111-1111-4111-8111-111111111111';
const PROJECT = '22222222-2222-4222-8222-222222222222';
const SPEC = '33333333-3333-4333-8333-333333333333';

/** Test fixture shaped like C4 `Overview`. Not an Engine response. */
const overview = (over: Partial<Overview> = {}): Overview => ({
  activeProjects: 3,
  runningRuns: 1,
  pendingApprovals: 2,
  verification: { passed: 7, failed: 4 },
  recentRuns: [],
  ...over,
});

const run = (over: Record<string, unknown> = {}) =>
  ({
    id: RUN,
    projectId: PROJECT,
    specId: SPEC,
    planId: null,
    state: 'VERIFYING',
    demo: false,
    faultInjection: null,
    repairAttempts: 0,
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:05:00.000Z',
    ...over,
  }) as Overview['recentRuns'][number];

const props = (over: Partial<OverviewViewProps> = {}): OverviewViewProps => ({
  overview: overview(),
  unavailable: '',
  specifications: 5,
  specificationsNote: '',
  submitHref: '/projects',
  apps: appLinks({}),
  ...over,
});

const card = (label: string) => {
  const el = screen.getByText(label).parentElement;
  if (el === null) throw new Error('no card');
  return within(el);
};

describe('OverviewView', () => {
  it('shows the Engine numbers and nothing derived from them', () => {
    render(<OverviewView {...props()} />);
    expect(card('Projects').getByText('3')).toBeTruthy();
    expect(screen.getByTestId('spec-count').textContent).toBe(
      '5 specifications across your projects.',
    );
    expect(card('Runs in progress').getByText('1')).toBeTruthy();
    expect(card('Awaiting approval').getByText('2')).toBeTruthy();
    expect(card('Verified runs').getByText('7')).toBeTruthy();
    expect(card('Verified runs').getByText('4 failed verification')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/%/);
  });

  it('without overview data shows an em dash and the reason, never zero', () => {
    render(
      <OverviewView
        {...props({
          overview: null,
          unavailable: 'The Engine does not provide this count yet.',
          specifications: null,
          specificationsNote: 'Your role cannot list specifications.',
        })}
      />,
    );
    for (const label of ['Projects', 'Runs in progress', 'Awaiting approval', 'Verified runs'])
      expect(card(label).getByText('—')).toBeTruthy();
    expect(card('Projects').getByText('The Engine does not provide this count yet.')).toBeTruthy();
    expect(screen.getByTestId('spec-count').textContent).toMatch(
      /Your role cannot list specifications/,
    );
  });

  it('offers the primary action only when the role can submit', () => {
    render(<OverviewView {...props()} />);
    expect(screen.getByRole('link', { name: 'Submit a specification' }).getAttribute('href')).toBe(
      '/projects',
    );
    cleanup();
    render(<OverviewView {...props({ submitHref: null })} />);
    expect(screen.queryByRole('link', { name: 'Submit a specification' })).toBeNull();
    expect(screen.getByText('Your role cannot submit specifications.')).toBeTruthy();
  });

  it('links the two apps to external URLs in a new tab with no metrics', () => {
    render(<OverviewView {...props()} />);
    const open = screen.getAllByRole('link', { name: /Open/ });
    expect(open.map((a) => a.getAttribute('href'))).toEqual([
      'http://localhost:3001',
      'http://localhost:3002',
    ]);
    for (const a of open) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(screen.getAllByText('Built on the shared application foundation')).toHaveLength(2);
  });

  it('shows empty activity and an empty pipeline note when there is no run', () => {
    render(<OverviewView {...props()} />);
    expect(screen.getByTestId('no-activity')).toBeTruthy();
    expect(screen.getByTestId('pipeline-note').textContent).toBe(
      'No run yet. Submit a specification to start one.',
    );
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
  });

  it('lists real runs newest first and highlights the latest run state in the pipeline', () => {
    const older = run({
      id: '44444444-4444-4444-8444-444444444444',
      state: 'DELIVERED',
      updatedAt: '2026-11-29T10:00:00.000Z',
    });
    render(<OverviewView {...props({ overview: overview({ recentRuns: [older, run()] }) })} />);
    const links = screen.getAllByRole('link', { name: /^Run / });
    expect(links.map((a) => a.textContent)).toEqual(['Run 11111111', 'Run 44444444']);
    expect(document.querySelector('[aria-current="step"]')?.textContent).toBe('Verify');
  });

  it('highlights no step for a failed run and says so', () => {
    render(
      <OverviewView
        {...props({ overview: overview({ recentRuns: [run({ state: 'FAILED' })] }) })}
      />,
    );
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
    expect(screen.getByTestId('pipeline-note').textContent).toMatch(/ended as failed/);
  });
});

describe('pipeline and ghost helpers', () => {
  it('maps every run state to a step or none', () => {
    expect(stepOfState('BUILDING')).toBe('build');
    expect(stepOfState('REPAIRING')).toBe('repair');
    expect(stepOfState('AWAITING_APPROVAL')).toBe('deliver');
    expect(stepOfState('CANCELLED')).toBeNull();
  });

  it('chooses the ghost line from real counts', () => {
    expect(overviewGhostLine(null)).toMatch(/cannot see/);
    expect(overviewGhostLine({ activeProjects: 1, runningRuns: 0, pendingApprovals: 0 })).toBe(
      'Nothing to haunt yet. Submit a specification.',
    );
    expect(overviewGhostLine({ activeProjects: 0, runningRuns: 0, pendingApprovals: 0 })).toMatch(
      /Create a project/,
    );
    expect(overviewGhostLine({ activeProjects: 1, runningRuns: 2, pendingApprovals: 0 })).toMatch(
      /2 runs are in progress/,
    );
    expect(overviewGhostLine({ activeProjects: 1, runningRuns: 0, pendingApprovals: 1 })).toMatch(
      /1 approval is waiting/,
    );
  });
});

describe('app links', () => {
  it('accepts only http(s) URLs and falls back otherwise', () => {
    expect(safeAppUrl('https://desk.example.test', 'x')).toBe('https://desk.example.test/');
    expect(safeAppUrl('javascript:alert(1)', 'http://localhost:3001')).toBe(
      'http://localhost:3001',
    );
    expect(safeAppUrl('not a url', 'fallback')).toBe('fallback');
    expect(safeAppUrl(undefined, 'fallback')).toBe('fallback');
  });
});
