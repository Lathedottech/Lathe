import { describe, expect, it } from 'vitest';
import { appName, countUpValue, filterItems, pipelineFor, runTitle } from './dashboard-view';

const states = (s: Parameters<typeof pipelineFor>[0]) => pipelineFor(s).map((p) => p.state);

describe('pipelineFor', () => {
  it('shows four pending steps when there is no run', () => {
    expect(states(null)).toEqual(['pending', 'pending', 'pending', 'pending']);
  });

  it('marks the spec step current while the run is defined or planned', () => {
    expect(states('DEFINED')).toEqual(['current', 'pending', 'pending', 'pending']);
    expect(states('PLANNED')).toEqual(['current', 'pending', 'pending', 'pending']);
  });

  it('marks earlier steps done and the active one current', () => {
    expect(states('BUILDING')).toEqual(['done', 'current', 'pending', 'pending']);
    expect(states('VERIFYING')).toEqual(['done', 'done', 'current', 'pending']);
    expect(states('REPAIRING')).toEqual(['done', 'done', 'current', 'pending']);
    expect(states('AWAITING_APPROVAL')).toEqual(['done', 'done', 'done', 'current']);
  });

  it('marks every step done once delivered', () => {
    expect(states('DELIVERED')).toEqual(['done', 'done', 'done', 'done']);
  });

  it('never claims a step done for a failed or cancelled run', () => {
    expect(states('FAILED')).not.toContain('done');
    expect(states('CANCELLED')).not.toContain('done');
  });
});

describe('labels', () => {
  it('names each run state in plain words', () => {
    expect(runTitle('AWAITING_APPROVAL')).toBe('Waiting for approval');
    expect(runTitle('FAILED')).toBe('Run failed');
  });

  it('names the two apps and keeps unknown folders as they are', () => {
    expect(appName('support-desk')).toBe('Support Desk');
    expect(appName('team-operations')).toBe('Team Operations');
    expect(appName('billing')).toBe('billing');
  });
});

describe('filterItems', () => {
  const items = [{ label: 'Projects' }, { label: 'Factory Runs' }, { label: 'Support Desk KB' }];

  it('returns everything for an empty query', () => {
    expect(filterItems(items, '  ')).toEqual(items);
  });

  it('matches case-insensitively', () => {
    expect(filterItems(items, 'RUNS')).toEqual([{ label: 'Factory Runs' }]);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterItems(items, 'zzz')).toEqual([]);
  });
});

describe('countUpValue', () => {
  it('starts at 0, ends at the target and never overshoots', () => {
    expect(countUpValue(38, 0, 900)).toBe(0);
    expect(countUpValue(38, 900, 900)).toBe(38);
    expect(countUpValue(38, 9000, 900)).toBe(38);
    expect(countUpValue(38, -10, 900)).toBe(0);
  });
});
