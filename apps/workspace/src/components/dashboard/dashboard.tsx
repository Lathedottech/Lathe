import type { Overview, Project } from '@lathe/shared-contracts';
import { appName, pipelineFor, runTitle } from '../../lib/dashboard-view';
import { WsIcon, type WsIconName } from '../shell/icons';
import { CountUp } from './count-up';
import styles from './dashboard.module.css';

/**
 * The Workspace dashboard (`/overview`). Every number and row is Engine data from
 * `GET /v1/overview` and `GET /v1/projects`. There are no trends or estimates: the Engine does not
 * return them, so they are not shown.
 */

interface Stat {
  readonly label: string;
  readonly value: number;
  readonly icon: WsIconName;
  readonly note: string;
}

function StatCard({ stat }: { readonly stat: Stat }) {
  return (
    <article className={`${styles.card} ${styles.statCard}`}>
      <div className={styles.cardTop}>
        <span className={styles.statLabel}>{stat.label}</span>
        <span className={styles.iconTile}>
          <WsIcon name={stat.icon} size={20} />
        </span>
      </div>
      <p className={styles.statValue}>
        <CountUp value={stat.value} />
      </p>
      <p className={styles.statNote}>{stat.note}</p>
    </article>
  );
}

export function HeroBanner({ canCreate }: { readonly canCreate: boolean }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.logos} aria-hidden="true">
        <span className={styles.cube}>
          <img
            src="/brand/lathe-logo.png"
            width={72}
            height={72}
            alt=""
            className={styles.cubeLogo}
          />
        </span>
        <span className={styles.cube}>
          <img
            src="/brand/kiro-logo.svg"
            width={48}
            height={48}
            alt=""
            className={styles.cubeKiro}
          />
        </span>
      </div>
      <div className={styles.heroText}>
        <h2 id="hero-title" className={styles.heroTitle}>
          Build with Agents, Operate with Solutions
        </h2>
        <p className={styles.heroSubtitle}>
          Create, run, and scale applications from a single workspace.
        </p>
      </div>
      <a href="/projects" className={styles.heroButton}>
        {canCreate ? 'Create project' : 'Open projects'}
        <WsIcon name="arrow-right" size={16} />
      </a>
    </section>
  );
}

function ProjectCard({ project }: { readonly project: Project }) {
  return (
    <article className={styles.card}>
      <div className={styles.projectHead}>
        <span className={styles.iconTile}>
          <WsIcon name={project.targetApp === 'team-operations' ? 'users' : 'headset'} size={22} />
        </span>
        <div className={styles.projectTitleBlock}>
          <h3 className={styles.projectTitle}>{project.name}</h3>
          <p className={styles.muted}>Builds into {appName(project.targetApp)}</p>
        </div>
      </div>
      <dl className={styles.projectMeta}>
        <dt>Repository</dt>
        <dd>
          {project.repository
            ? `${project.repository.owner}/${project.repository.name}`
            : 'Not connected'}
        </dd>
        <dt>Created</dt>
        <dd>{new Date(project.createdAt).toLocaleDateString('en')}</dd>
      </dl>
      <a href={`/projects/${encodeURIComponent(project.id)}`} className={styles.openButton}>
        Open
      </a>
    </article>
  );
}

export function Dashboard({
  overview,
  projects,
  canCreate,
}: {
  readonly overview: Overview;
  /** `null` when the role cannot list projects; the section is then not shown. */
  readonly projects: readonly Project[] | null;
  readonly canCreate: boolean;
}) {
  const stats: readonly Stat[] = [
    {
      label: 'Projects',
      value: overview.activeProjects,
      icon: 'folder',
      note: 'In this organization',
    },
    {
      label: 'Running',
      value: overview.runningRuns,
      icon: 'play',
      note: 'Building, verifying or repairing',
    },
    {
      label: 'Approvals',
      value: overview.pendingApprovals,
      icon: 'check',
      note: 'Waiting for a person',
    },
    {
      label: 'Verifications',
      value: overview.verification.passed + overview.verification.failed,
      icon: 'shield-check',
      note: `${String(overview.verification.passed)} passed, ${String(overview.verification.failed)} failed`,
    },
  ];
  const latest = overview.recentRuns[0];
  const steps = pipelineFor(latest?.state ?? null);
  const names = new Map((projects ?? []).map((p) => [p.id, p.name]));

  return (
    <div className={styles.dashboard}>
      <section className={styles.stats} aria-label="Summary">
        {stats.map((s) => (
          <StatCard key={s.label} stat={s} />
        ))}
      </section>

      <HeroBanner canCreate={canCreate} />

      {projects !== null && (
        <section className={styles.section} aria-labelledby="projects-title">
          <div className={styles.sectionHead}>
            <h2 id="projects-title" className={styles.sectionTitle}>
              Projects
            </h2>
            <a href="/projects" className={styles.link}>
              View all
              <WsIcon name="arrow-right" size={14} />
            </a>
          </div>
          {projects.length === 0 ? (
            <p className={styles.empty}>No project yet. Create one to start a factory run.</p>
          ) : (
            <div className={styles.projectGrid}>
              {projects.slice(0, 4).map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>
          )}
        </section>
      )}

      <div className={styles.bottom}>
        <section className={styles.panel} aria-labelledby="activity-title">
          <div className={styles.sectionHead}>
            <h2 id="activity-title" className={styles.sectionTitle}>
              Recent runs
            </h2>
          </div>
          {overview.recentRuns.length === 0 ? (
            <p className={styles.empty}>No run yet. Runs start from an approved specification.</p>
          ) : (
            <ul className={styles.activityList}>
              {overview.recentRuns.slice(0, 5).map((run) => (
                <li key={run.id} className={styles.activityRow}>
                  <span className={styles.iconTile}>
                    <WsIcon
                      name={
                        run.state === 'FAILED'
                          ? 'x'
                          : run.state === 'DELIVERED'
                            ? 'package'
                            : 'play'
                      }
                      size={18}
                    />
                  </span>
                  <span className={styles.activityText}>
                    <a
                      href={`/projects/${encodeURIComponent(run.projectId)}`}
                      className={styles.activityTitle}
                    >
                      {runTitle(run.state)}
                    </a>
                    <span className={styles.muted}>
                      {names.get(run.projectId) ?? 'Project'} · run {run.id.slice(0, 8)}
                      {run.demo ? ' · demo' : ''}
                    </span>
                  </span>
                  <time className={styles.activityTime} dateTime={run.updatedAt}>
                    {new Date(run.updatedAt).toLocaleString('en')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="pipeline-title">
          <div className={styles.sectionHead}>
            <h2 id="pipeline-title" className={styles.sectionTitle}>
              Factory pipeline
            </h2>
          </div>
          <p className={styles.muted}>
            {latest === undefined
              ? 'No run yet.'
              : `Latest run ${latest.id.slice(0, 8)}: ${runTitle(latest.state)}.`}
          </p>
          <ol className={styles.stepper}>
            {steps.map((step) => (
              <li
                key={step.id}
                className={styles.step}
                data-state={step.state}
                aria-current={step.state === 'current' ? 'step' : undefined}
              >
                <span className={styles.stepMark} aria-hidden="true">
                  {step.state === 'done' && <WsIcon name="check" size={14} />}
                </span>
                <span className={styles.stepText}>
                  <span className={styles.stepLabel}>{step.label}</span>
                  <span className={styles.muted}>{step.detail}</span>
                </span>
                <span className={styles.stepState}>
                  {step.state === 'done'
                    ? 'Completed'
                    : step.state === 'current'
                      ? 'In progress'
                      : 'Pending'}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
