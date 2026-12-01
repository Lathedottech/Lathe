import { describe, expect, it } from 'vitest';
import { TASK_STATUSES } from '../../server/schema';
import { isCurrent } from '../shell/nav-links';
import { BOARD_ORDER, TASK_STATUS_LABEL, openTasks, plural, sumCounts } from './labels';

describe('task labels', () => {
  it('the board has one column per task state, in the schema order', () => {
    expect([...BOARD_ORDER]).toEqual([...TASK_STATUSES]);
    for (const s of TASK_STATUSES) expect(TASK_STATUS_LABEL[s].text).not.toBe('');
  });

  it('sums counts and treats a project without task access as nothing', () => {
    expect(
      sumCounts([{ todo: 1, doing: 2, done: 3 }, null, { todo: 4, doing: 0, done: 1 }]),
    ).toEqual({ todo: 5, doing: 2, done: 4 });
    expect(sumCounts([])).toEqual({ todo: 0, doing: 0, done: 0 });
    expect(openTasks({ todo: 5, doing: 2, done: 4 })).toBe(7);
  });

  it('writes counts as words', () => {
    expect(plural(1, 'project')).toBe('1 project');
    expect(plural(0, 'project')).toBe('0 projects');
  });

  it('marks a section for its page and pages below it only', () => {
    expect(isCurrent('/teams', '/teams/123')).toBe(true);
    expect(isCurrent('/teams', '/teamsx')).toBe(false);
  });
});
