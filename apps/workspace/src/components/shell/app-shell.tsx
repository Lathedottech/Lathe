import type { ReactNode } from 'react';
import type { Me, Project } from '@lathe/shared-contracts';
import { BrandMark } from '../brand';
import { appLinks } from './app-links';
import { ExternalIcon, SupportDeskIcon, TeamOperationsIcon } from './icons';
import { OrgMenu } from './org-menu';
import { ProjectSelector } from './project-selector';
import { visibleSections } from './sections';
import { ShellNav } from './shell-nav';
import { TopTitle } from './top-title';
import { UserMenu } from './user-menu';
import styles from './shell.module.css';

export interface AppShellProps {
  readonly me: Me;
  /** `null` when the user cannot list projects in the active org. */
  readonly projects: readonly Project[] | null;
  readonly children: ReactNode;
}

/** Authenticated Workspace frame: sidebar (brand, sections, apps, org), top bar and the page. */
export function AppShell({ me, projects, children }: AppShellProps) {
  const apps = appLinks();
  return (
    <div className={`theme-mono ${styles.shell}`}>
      <aside className={styles.side}>
        <a className={styles.brand} href="/overview">
          <BrandMark size={28} />
          <span className={styles.brandText}>
            <span className={styles.brandName}>Lathe</span>
            <span className={styles.brandSub}>Mini Software Factory</span>
          </span>
        </a>
        <ShellNav sections={visibleSections(me.permissions)} />
        <nav aria-label="Applications" className={styles.apps}>
          <p className={styles.groupLabel}>Applications</p>
          <ul className={styles.appList}>
            {apps.map((app) => (
              <li key={app.id}>
                <a
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.appLink}
                >
                  <span className={styles.appIcon} aria-hidden="true">
                    {app.id === 'support-desk' ? <SupportDeskIcon /> : <TeamOperationsIcon />}
                  </span>
                  <span className={styles.appName}>{app.name}</span>
                  <span className={styles.external} aria-hidden="true">
                    <ExternalIcon />
                  </span>
                  <span className="visually-hidden">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.org}>
          <OrgMenu memberships={me.memberships} activeOrgId={me.activeOrgId} />
        </div>
      </aside>
      <header className={styles.top}>
        <TopTitle />
        <ProjectSelector projects={projects} />
        <div className={styles.topEnd}>
          <UserMenu name={me.user.name} email={me.user.email} />
        </div>
      </header>
      <main className={styles.main} id="main">
        {children}
      </main>
    </div>
  );
}
