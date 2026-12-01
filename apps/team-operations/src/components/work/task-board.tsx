import type { ReactNode } from 'react';
import type { TaskStatus } from '../../server/schema';
import type { Task } from '../../server/work';
import { Chip } from '../ui';
import styles from './work.module.css';
import { BOARD_ORDER, TASK_STATUS_LABEL } from './labels';

/**
 * A project's tasks as three columns, one per state (task P7-04). `controls` renders the
 * actions a role may take on a card; `assignees` maps membership ids to names, or is
 * `null` when the viewer may not read members.
 */
export function TaskBoard({
  tasks,
  assignees,
  controls,
}: {
  readonly tasks: readonly Task[];
  readonly assignees: ReadonlyMap<string, string> | null;
  readonly controls: (task: Task) => ReactNode;
}) {
  const by = (s: TaskStatus) => tasks.filter((t) => t.status === s);
  return (
    <div className={styles.board}>
      {BOARD_ORDER.map((status) => {
        const column = by(status);
        const label = TASK_STATUS_LABEL[status];
        return (
          <section key={status} className={styles.column} aria-label={label.text}>
            <h2 className={styles.columnTitle}>
              <Chip tone={label.tone}>{label.text}</Chip>
              <span className={styles.count}>{column.length}</span>
            </h2>
            {column.length === 0 ? (
              <p className={styles.emptyColumn}>No tasks here.</p>
            ) : (
              <ul className={styles.cards}>
                {column.map((t) => (
                  <li key={t.id} className={styles.card}>
                    <p className={styles.cardTitle}>{t.title}</p>
                    {assignees !== null && (
                      <p className={styles.cardMeta}>
                        {t.assigneeMembershipId === null
                          ? 'Unassigned'
                          : (assignees.get(t.assigneeMembershipId) ?? 'Former member')}
                      </p>
                    )}
                    {controls(t)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
