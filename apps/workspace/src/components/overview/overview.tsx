import type { Overview as OverviewData } from '@lathe/shared-contracts';
import { BrandMark } from '../brand';
import { SectionIcon, SupportDeskIcon, TeamOperationsIcon } from '../shell/icons';
import type { AppLink } from '../shell/app-links';
import { Badge, ButtonLink, Card, Stat, StatusChip } from '../ui';
import { PIPELINE_STEPS, latestRun, newestFirst, stepOfState } from './pipeline';
import styles from './overview.module.css';

export interface OverviewViewProps {
  /** `null` when the Engine did not answer `getOverview` (absent route, no access, error). */
  readonly overview: OverviewData | null;
  /** Why the numbers are missing, shown on each card. Empty when `overview` is present. */
  readonly unavailable: string;
  /** Specifications across the projects, or `null` when it could not be counted completely. */
  readonly specifications: number | null;
  readonly specificationsNote: string;
  /** Where "Submit a specification" goes, or `null` when the role cannot submit. */
  readonly submitHref: string | null;
  readonly apps: readonly AppLink[];
}

const when = (iso: string) => new Date(iso).toLocaleString('en');

/** The Workspace home (P9-10). Every number is an Engine number; a missing one shows an em dash and the reason. */
export function OverviewView({
  overview,
  unavailable,
  specifications,
  specificationsNote,
  submitHref,
  apps,
}: OverviewViewProps) {
  const o = overview;
  const missing = o === null ? unavailable : undefined;
  const runs = o === null ? [] : newestFirst(o.recentRuns);
  const latest = o === null ? undefined : latestRun(o.recentRuns);
  const step = latest === undefined ? null : stepOfState(latest.state);

  return (
    <div className={styles.stack}>
      <Card className={styles.hero}>
        <div className={styles.heroCopy}>
          <h2 className={styles.heroTitle}>Build with agents. Lathe verifies. You approve.</h2>
          <p className={styles.heroText}>
            Agents write the code. Lathe verifies it in a fresh container. You approve the draft
            pull request.
          </p>
          <p className={styles.note} data-testid="spec-count">
            {specifications === null
              ? `Specifications: — (${specificationsNote})`
              : `${String(specifications)} ${specifications === 1 ? 'specification' : 'specifications'} across your projects.`}
          </p>
          <div className={styles.heroAction}>
            {submitHref !== null ? (
              <ButtonLink href={submitHref} variant="primary">
                Submit a specification
              </ButtonLink>
            ) : (
              <p className={styles.note}>Your role cannot submit specifications.</p>
            )}
          </div>
        </div>
        <div className={styles.heroMark} aria-hidden="true">
          <BrandMark size={120} />
        </div>
      </Card>
      <section className={styles.stats} aria-label="Factory counts">
        <Card className={styles.stat}>
          <Stat
            label="Projects"
            icon={<SectionIcon href="/projects" />}
            value={o?.activeProjects ?? null}
            {...(missing !== undefined ? { detail: missing } : {})}
          />
        </Card>
        <Card className={styles.stat}>
          <Stat
            label="Runs in progress"
            icon={<SectionIcon href="/runs" />}
            value={o?.runningRuns ?? null}
            {...(missing !== undefined ? { detail: missing } : {})}
          />
        </Card>
        <Card className={styles.stat}>
          <Stat
            label="Awaiting approval"
            icon={<SectionIcon href="/deliveries" />}
            value={o?.pendingApprovals ?? null}
            {...(missing !== undefined ? { detail: missing } : {})}
          />
        </Card>
        <Card className={styles.stat}>
          <Stat
            label="Verified runs"
            icon={<SectionIcon href="/verification" />}
            value={o?.verification.passed ?? null}
            detail={
              o === null ? unavailable : `${String(o.verification.failed)} failed verification`
            }
          />
        </Card>
      </section>
      <section aria-labelledby="apps-title" className={styles.section}>
        <h2 id="apps-title" className={styles.sectionTitle}>
          Applications
        </h2>
        <div className={styles.apps}>
          {apps.map((app) => (
            <Card key={app.id} className={styles.app}>
              <div className={styles.appHead}>
                <span className={styles.appIcon} aria-hidden="true">
                  {app.id === 'support-desk' ? <SupportDeskIcon /> : <TeamOperationsIcon />}
                </span>
                <h3 className={styles.appName}>{app.name}</h3>
              </div>
              <p className={styles.appText}>{app.description}</p>
              <p className={styles.note}>Built on the shared application foundation</p>
              <ButtonLink
                href={app.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.open}
              >
                Open <span aria-hidden="true">↗</span>
                <span className="visually-hidden">{app.name} (opens in a new tab)</span>
              </ButtonLink>
            </Card>
          ))}
        </div>
      </section>

      <div className={styles.lower}>
        <Card title="Recent activity" level={2}>
          {o === null ? (
            <p className={styles.note}>{unavailable}</p>
          ) : runs.length === 0 ? (
            <p className={styles.note} data-testid="no-activity">
              No activity yet. Runs you start appear here.
            </p>
          ) : (
            <ul className={styles.activity}>
              {runs.slice(0, 6).map((r) => (
                <li key={r.id} className={styles.activityItem}>
                  <a href={`/runs/${encodeURIComponent(r.id)}`}>Run {r.id.slice(0, 8)}</a>
                  <StatusChip status={r.state} />
                  {r.demo && <Badge>Demo</Badge>}
                  <time className={styles.when} dateTime={r.updatedAt}>
                    {when(r.updatedAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Factory pipeline" level={2}>
          <ol className={styles.pipeline} aria-label="Pipeline steps">
            {PIPELINE_STEPS.map((s) => (
              <li
                key={s.id}
                className={styles.step}
                data-current={step === s.id}
                aria-current={step === s.id ? 'step' : undefined}
              >
                <span className={styles.dot} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ol>
          <p className={styles.note} data-testid="pipeline-note">
            {o === null
              ? unavailable
              : latest === undefined
                ? 'No run yet. Submit a specification to start one.'
                : step === null
                  ? `The latest run (${latest.id.slice(0, 8)}) ended as ${latest.state === 'FAILED' ? 'failed' : 'cancelled'}.`
                  : `Latest run ${latest.id.slice(0, 8)} is at ${PIPELINE_STEPS.find((s) => s.id === step)?.label ?? ''}.`}
          </p>
        </Card>
      </div>
    </div>
  );
}
