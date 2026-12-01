import type { TaskStatus } from '../../server/schema';
import type { TaskCounts } from '../../server/work';
import type { Tone } from '../ui';

/** Words and tones for task states (task P7-04), shared by every page. */
export const TASK_STATUS_LABEL: Readonly<Record<TaskStatus, { text: string; tone: Tone }>> = {
  todo: { text: 'To do', tone: 'neutral' },
  doing: { text: 'In progress', tone: 'info' },
  done: { text: 'Done', tone: 'success' },
};

/** Board column order. Kept here (types only from the schema) so UI code never loads the DB layer. */
export const BOARD_ORDER = ['todo', 'doing', 'done'] as const satisfies readonly TaskStatus[];

export const ZERO: TaskCounts = { todo: 0, doing: 0, done: 0 };

/** Adds task counts; `null` (no access to the project's tasks) counts as nothing. */
export function sumCounts(list: readonly (TaskCounts | null)[]): TaskCounts {
  return list.reduce<TaskCounts>(
    (acc, c) =>
      c === null
        ? acc
        : { todo: acc.todo + c.todo, doing: acc.doing + c.doing, done: acc.done + c.done },
    ZERO,
  );
}

/** Open work: tasks not done yet. */
export const openTasks = (c: TaskCounts): number => c.todo + c.doing;

/** "1 project", "3 projects". */
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${String(n)} ${n === 1 ? one : many}`;
