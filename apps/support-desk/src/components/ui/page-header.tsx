import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './page-header.module.css';

export interface Crumb {
  readonly label: string;
  /** Omitted for plain text, such as the product name or the current page (the last crumb). */
  readonly href?: string;
}

/** Breadcrumb, page title, one line of context and the page's primary action. */
export function PageHeader({
  crumbs,
  title,
  lede,
  action,
}: {
  readonly crumbs: readonly Crumb[];
  readonly title: string;
  readonly lede?: string;
  readonly action?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <nav aria-label="Breadcrumb">
        <ol className={styles.crumbs}>
          {crumbs.map((c, i) => (
            <li key={`${c.label}-${String(i)}`}>
              {c.href !== undefined ? (
                <Link href={c.href}>{c.label}</Link>
              ) : (
                <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className={styles.row}>
        <div className={styles.text}>
          <h1 className={styles.title}>{title}</h1>
          {lede !== undefined && <p className={styles.lede}>{lede}</p>}
        </div>
        {action !== undefined && <div className={styles.action}>{action}</div>}
      </div>
    </header>
  );
}
