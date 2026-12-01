import Link from 'next/link';
import type { OverviewTeam } from '../../server/work';
import styles from './work.module.css';
import { openTasks, plural, sumCounts } from './labels';

/** Teams as cards: name, how many projects the viewer can see, and their open tasks. */
export function TeamCards({ teams }: { readonly teams: readonly OverviewTeam[] }) {
  return (
    <ul className={styles.teamGrid}>
      {teams.map((t) => {
        const counts = sumCounts(t.projects.map((p) => p.tasks));
        return (
          <li key={t.id}>
            <Link href={`/teams/${t.id}`} className={styles.teamCard}>
              <span className={styles.teamName}>{t.name}</span>
              <span className={styles.teamMeta}>
                {plural(t.projects.length, 'project')} · {plural(openTasks(counts), 'open task')}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
