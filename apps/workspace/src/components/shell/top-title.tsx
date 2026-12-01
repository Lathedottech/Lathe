'use client';
import { usePathname } from 'next/navigation';
import { SECTIONS } from './sections';
import styles from './shell.module.css';
/** Current section name in the top bar. The page's own `h1` stays in the content. */
export function TopTitle() {
  const pathname = usePathname();
  const s = SECTIONS.find((x) => pathname === x.href || pathname.startsWith(`${x.href}/`));
  return (
    <p className={styles.topTitle} data-testid="top-title">
      {s?.label ?? 'Workspace'}
    </p>
  );
}
