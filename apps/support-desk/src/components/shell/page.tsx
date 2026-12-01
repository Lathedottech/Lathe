import type { ReactNode } from 'react';
import styles from './shell.module.css';

/** Vertical rhythm of one page body. */
export function Page({ children }: { readonly children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}
