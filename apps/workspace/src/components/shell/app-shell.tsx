import type { ReactNode } from 'react';
import type { Me, Project } from '@lathe/shared-contracts';
import { AppFrame } from './app-frame';
import { CommandPalette, type PaletteItem } from './command-palette';
import { OrgMenu } from './org-menu';
import { ProjectSelector } from './project-selector';
import { visibleSections } from './sections';
import { ShellNav } from './shell-nav';
import { UserMenu } from './user-menu';
import styles from './shell.module.css';

export interface AppShellProps {
  readonly me: Me;
  /** `null` when the user cannot list projects in the active org. */
  readonly projects: readonly Project[] | null;
  readonly children: ReactNode;
}

function initialOf(text: string): string {
  return (text.trim().charAt(0) || '?').toUpperCase();
}

/** Authenticated Workspace frame: sidebar, top bar and the page. All data comes from the Engine. */
export function AppShell({ me, projects, children }: AppShellProps) {
  const sections = visibleSections(me.permissions);
  const active = me.memberships.find((m) => m.orgId === me.activeOrgId);
  // The palette can only jump to places the user can already see.
  const paletteItems: readonly PaletteItem[] = [
    ...sections.map((s) => ({ id: `s-${s.href}`, label: s.label, href: s.href, group: 'Section' })),
    ...(projects ?? []).map((p) => ({
      id: `p-${p.id}`,
      label: p.name,
      href: `/projects/${encodeURIComponent(p.id)}`,
      group: 'Project',
    })),
  ];

  const sidebar = (
    <>
      <a className={styles.brand} href="/overview">
        <img src="/brand/lathe-logo.png" width={40} height={40} alt="" />
        <span className={styles.brandText}>
          <span className={styles.wordmark}>Lathe</span>
          <span className={styles.brandSub}>Mini Software Factory</span>
        </span>
      </a>
      <ShellNav sections={sections} />
      <div className={styles.orgCard}>
        <span className={styles.avatar} aria-hidden="true">
          {initialOf(active?.orgName ?? '?')}
        </span>
        <OrgMenu memberships={me.memberships} activeOrgId={me.activeOrgId} />
      </div>
    </>
  );

  const topbar = (
    <>
      <CommandPalette items={paletteItems} />
      <ProjectSelector projects={projects} />
      <div className={styles.topEnd}>
        <span className={`${styles.avatar} ${styles.avatarUser}`} aria-hidden="true">
          {initialOf(me.user.name === '' ? me.user.email : me.user.name)}
        </span>
        <UserMenu name={me.user.name} email={me.user.email} />
      </div>
    </>
  );

  return (
    <AppFrame sidebar={sidebar} topbar={topbar}>
      {children}
    </AppFrame>
  );
}
