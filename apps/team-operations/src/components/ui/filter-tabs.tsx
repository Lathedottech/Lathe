import Link from 'next/link';
import styles from './filter-tabs.module.css';
import { cx } from './cx';

export interface FilterTab {
  readonly key: string;
  readonly label: string;
  readonly href: string;
}

/** List filters as plain links, so they work without script and keep a shareable URL. */
export function FilterTabs({
  label,
  tabs,
  current,
}: {
  readonly label: string;
  readonly tabs: readonly FilterTab[];
  readonly current: string;
}) {
  return (
    <nav aria-label={label}>
      <ul className={styles.tabs}>
        {tabs.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={t.key === current ? 'page' : undefined}
              className={cx(styles.tab, t.key === current && styles.active)}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
