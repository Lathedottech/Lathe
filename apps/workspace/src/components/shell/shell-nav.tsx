'use client';

import { usePathname } from 'next/navigation';
import { WsIcon, type WsIconName } from './icons';
import type { Section } from './sections';
import styles from './shell.module.css';

const ICONS: Readonly<Record<string, WsIconName>> = {
  '/overview': 'layout',
  '/projects': 'folder',
  '/specifications': 'file-text',
  '/runs': 'play',
  '/agents': 'bot',
  '/verification': 'shield-check',
  '/deliveries': 'package',
  '/settings': 'settings',
};

function isCurrent(href: string, current: string): boolean {
  return current === href || current.startsWith(`${href}/`);
}

/**
 * Sidebar navigation with the current section marked. Sections are filtered on the server by the
 * user's permissions; hiding one is a hint, and the Engine still checks every request.
 */
export function ShellNav({ sections }: { readonly sections: readonly Section[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace">
      <ul className={styles.navList}>
        {sections.map((s) => {
          const active = isCurrent(s.href, pathname);
          return (
            <li key={s.href}>
              <a
                href={s.href}
                aria-current={active ? 'page' : undefined}
                className={active ? styles.navActive : styles.navItem}
              >
                <WsIcon name={ICONS[s.href] ?? 'layout'} size={18} />
                {s.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
