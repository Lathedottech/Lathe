'use client';

import { useState, type ReactNode } from 'react';
import { WsIcon } from './icons';
import styles from './shell.module.css';

/**
 * The two-part frame: sidebar and main column. On phones the sidebar is off screen and slides in
 * from the menu button. The button reports its state with `aria-expanded`; Escape and the scrim
 * close it.
 */
export function AppFrame({
  sidebar,
  topbar,
  children,
}: {
  readonly sidebar: ReactNode;
  readonly topbar: ReactNode;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.app}>
      <div
        className={styles.frame}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <aside
          id="workspace-sidebar"
          className={styles.sidebar}
          data-open={open ? 'true' : 'false'}
        >
          <button
            type="button"
            className={styles.sidebarClose}
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <WsIcon name="x" size={18} />
          </button>
          {sidebar}
        </aside>
        {open && (
          <button
            type="button"
            className={styles.scrim}
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          />
        )}
        <div className={styles.column}>
          <header className={styles.top}>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.menuButton}`}
              aria-label="Open navigation"
              aria-expanded={open}
              aria-controls="workspace-sidebar"
              onClick={() => setOpen((v) => !v)}
            >
              <WsIcon name="menu" size={20} />
            </button>
            {topbar}
          </header>
          <main className={styles.main} id="main">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
