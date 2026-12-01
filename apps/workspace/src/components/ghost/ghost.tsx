import type { ReactNode } from 'react';
import { cx } from '../ui/cx';
import styles from './ghost.module.css';

export interface GhostProps {
  /** One line naming the next action or the real state. Never decoration only. */
  readonly message: string;
  /** `boo` is the red reaction to a caught fault; it needs a `label`. */
  readonly tone?: 'guide' | 'boo';
  /** Shown next to the message, for example "injected by Lathe". */
  readonly label?: string;
  readonly children?: ReactNode;
}

/**
 * The ghost guide (P9-10). It sits in the page flow, never over a control, and its
 * only content is the message: the drawing is hidden from assistive technology and
 * the sentence is the text alternative. The float animation stops under
 * `prefers-reduced-motion`.
 */
export function Ghost({ message, tone = 'guide', label, children }: GhostProps) {
  return (
    <aside
      className={cx(styles.ghost, tone === 'boo' && styles.boo)}
      aria-label={tone === 'boo' ? 'Ghost: a gate caught a fault' : 'Ghost guide'}
      data-tone={tone}
      data-testid="ghost"
    >
      <svg
        className={styles.figure}
        width="32"
        height="36"
        viewBox="0 0 32 36"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M4 32V16C4 8.8 9.2 4 16 4s12 4.8 12 12v16l-4-3-4 3-4-3-4 3-4-3z" />
        <circle cx="12" cy="16" r="1.8" fill="currentColor" />
        <circle cx="20" cy="16" r="1.8" fill="currentColor" />
      </svg>
      <p className={styles.message}>
        <span className="visually-hidden">The ghost says: </span>
        {message}
        {label !== undefined && <span className={styles.label}>{label}</span>}
      </p>
      {children}
    </aside>
  );
}
