import type { ReactNode } from 'react';
import styles from './chip.module.css';
import { cx } from './cx';

export type Tone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';

/** A short status label. The text always carries the meaning; color only repeats it. */
export function Chip({
  tone = 'neutral',
  title,
  children,
}: {
  readonly tone?: Tone;
  readonly title?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <span className={cx(styles.chip, styles[tone])} title={title}>
      {children}
    </span>
  );
}
