import type { ReactNode } from 'react';
import { OrgSwitcher, SignOutButton, type OrgOption } from '../../app/_components/forms';
import { NavLinks, type NavItem } from './nav-links';
import styles from './shell.module.css';

export interface ShellUser {
  readonly name: string;
  readonly email: string;
}

/**
 * Team Operations frame (task P7-04): sidebar with the sections the role can use, the
 * org menu with the user's role in it, and the page. Hiding a section is a hint only:
 * every page loads its data through an action that checks the permission again.
 */
export function AppShell({
  user,
  memberships,
  activeOrgId,
  permissions,
  children,
}: {
  readonly user: ShellUser;
  readonly memberships: readonly (OrgOption & { readonly role: string })[];
  readonly activeOrgId: string | null;
  readonly permissions: readonly string[];
  readonly children: ReactNode;
}) {
  const items: NavItem[] = [];
  if (activeOrgId !== null) {
    items.push({ href: '/overview', label: 'Overview' }, { href: '/teams', label: 'Teams' });
    if (permissions.includes('members.read')) items.push({ href: '/members', label: 'Members' });
  }
  const active = memberships.find((m) => m.orgId === activeOrgId);
  return (
    <div className={styles.shell}>
      <a className="visually-hidden" href="#main">
        Skip to content
      </a>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            L
          </span>
          <span className={styles.brandText}>
            <span className={styles.brandName}>Team Operations</span>
            <span className={styles.brandSub}>Built on Lathe</span>
          </span>
        </div>
        {items.length > 0 && <NavLinks items={items} />}
        <div className={styles.account}>
          <OrgSwitcher memberships={memberships} activeOrgId={activeOrgId} />
          {active !== undefined && (
            <p className={styles.role}>
              Your role: <strong data-testid="active-role">{active.role}</strong>
            </p>
          )}
          <p className={styles.user}>
            <span>{user.name === '' ? user.email : user.name}</span>
            {user.name !== '' && <span className={styles.muted}>{user.email}</span>}
          </p>
          <SignOutButton />
        </div>
      </aside>
      <main className={styles.main} id="main">
        {children}
      </main>
    </div>
  );
}
