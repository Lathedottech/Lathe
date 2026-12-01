import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyRunView, type RunView } from '../../lib/run-view';
import { Ghost } from './ghost';
import { BOO_LINE, isFaultCaught, runGhostLine } from './lines';

afterEach(cleanup);

const failing = (gate: 'tenant-isolation' | 'rbac') =>
  ({
    attempt: 0,
    gates: [{ gate, status: 'failed' }],
  }) as unknown as RunView['attempts'][number];

const fault = { name: 'drop-tenant-filter', label: 'injected by Lathe' } as const;

describe('Ghost', () => {
  it('has a text alternative: the message is text, the drawing is hidden', () => {
    const { container } = render(<Ghost message="Submit a specification." />);
    expect(screen.getByText('Submit a specification.')).toBeTruthy();
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('complementary', { name: 'Ghost guide' })).toBeTruthy();
  });

  it('shows the label next to a boo message', () => {
    render(<Ghost tone="boo" message={BOO_LINE} label="injected by Lathe" />);
    expect(screen.getByText('injected by Lathe')).toBeTruthy();
    expect(screen.getByTestId('ghost').getAttribute('data-tone')).toBe('boo');
  });

  it('stops its animation under prefers-reduced-motion', () => {
    const css = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'ghost.module.css'),
      'utf8',
    );
    expect(
      /prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.figure\s*\{[^}]*animation:\s*none/.test(css),
    ).toBe(true);
  });

  it('never positions itself over the page', () => {
    const css = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'ghost.module.css'),
      'utf8',
    );
    expect(css).not.toMatch(/position:\s*(fixed|absolute)/);
  });
});

describe('ghost lines come from real state', () => {
  it('reacts only when tenant-isolation failed on an injected fault', () => {
    const base = emptyRunView('r');
    const caught: RunView = {
      ...base,
      state: 'REPAIRING',
      fault,
      attempts: [failing('tenant-isolation')],
    };
    expect(runGhostLine(caught)).toEqual({ line: BOO_LINE, boo: true });
    expect(runGhostLine({ ...caught, fault: null }).boo).toBe(false);
    expect(runGhostLine({ ...caught, attempts: [failing('rbac')] }).boo).toBe(false);
  });

  it('says what the run is doing in each state', () => {
    expect(runGhostLine({ ...emptyRunView('r'), state: 'BUILDING' }).line).toMatch(/builder/);
    expect(runGhostLine({ ...emptyRunView('r'), state: 'AWAITING_APPROVAL' }).line).toMatch(
      /approve/,
    );
    expect(runGhostLine(emptyRunView('r')).line).toMatch(/Waiting/);
  });

  it('isFaultCaught needs both facts', () => {
    const gates = [{ gate: 'tenant-isolation', status: 'failed' }] as const;
    expect(isFaultCaught({ gates, faultInjected: true })).toBe(true);
    expect(isFaultCaught({ gates, faultInjected: false })).toBe(false);
  });
});
