import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './stat-card.module.css';
import { cx } from './cx';

/**
 * One real count, linking to the list it counts. No trend or percentage: the app keeps
 * no history to compare against.
 */
export function StatCard({
  label,
  value,
  href,
  tone = 'neutral',
  hint,
}: {
  readonly label: string;
  readonly value: number;
  readonly href: string;
  readonly tone?: 'neutral' | 'warning' | 'danger';
  /** One short line under the number, for example what the card counts. */
  readonly hint?: string;
}) {
  return (
    <Link href={href} className={cx(styles.card, value > 0 && styles[tone])}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
      {hint !== undefined && <span className={styles.hint}>{hint}</span>}
    </Link>
  );
}

export function StatGrid({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={label} className={styles.grid}>
      {children}
    </section>
  );
}
