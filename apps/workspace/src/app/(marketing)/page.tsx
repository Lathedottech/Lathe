import type { Metadata } from 'next';
import Image from 'next/image';
import { TopNav } from '../../components/ui';
import {
  APPS,
  DEMO_VIDEO_URL,
  FOOTER_LINKS,
  HERO,
  KIRO,
  NAV,
  PLANTED,
  PLATFORM,
  REPO_URL,
  SIGN_IN_URL,
  STATUS_SHORT,
  STEPS,
  WORKFLOW,
  evidenceUrl,
  type Claim,
  type ClaimStatus,
} from './content';
import { Icon, type IconName } from './icons';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: { absolute: HERO.metaTitle },
  description: HERO.metaDescription,
};

const STATUS_ORDER: readonly ClaimStatus[] = ['built', 'in-progress', 'planned'];

/** One compact row of honest statuses. Each part links to its first evidence item. */
function StatusStrip() {
  const claims: readonly Claim[] = [...STEPS, WORKFLOW, ...APPS, ...PLATFORM, KIRO];
  return (
    <div className={styles.statusRow}>
      {STATUS_ORDER.map((status) => {
        const group = claims.filter((c) => c.status === status);
        return (
          <div key={status} className={styles.statusGroup} data-group={status}>
            <h3 className={styles.statusHead}>{STATUS_SHORT[status]}</h3>
            {group.length === 0 ? (
              <p className={styles.statusEmpty}>
                Nothing is only planned right now.{' '}
                <a href={`${REPO_URL}/tree/main/docs/backlog`}>See the backlog</a>.
              </p>
            ) : (
              <ul className={styles.statusList}>
                {group.map((c) => (
                  <li key={c.id} data-status={c.status}>
                    <a href={evidenceUrl(c.evidence[0] ?? '')}>{c.title}</a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LinkButton({
  href,
  variant,
  size,
  children,
}: {
  href: string;
  variant: 'primary' | 'ghost';
  size?: 'nav';
  children: string;
}) {
  const cls = [variant === 'primary' ? styles.ctaPrimary : styles.ctaSecondary];
  if (size === 'nav') cls.push(styles.ctaNav ?? '');
  return (
    <a href={href} className={cls.join(' ')}>
      {children}
    </a>
  );
}

function IconCircle({ name }: { name: IconName }) {
  return (
    <span className={styles.iconCircle}>
      <Icon name={name} />
    </span>
  );
}

/** A glass card that links to evidence or code. Equal heights come from the grid. */
function LinkCard({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <a href={href} className={styles.card}>
      <span className={styles.cardIcon}>
        <Icon name={icon} />
      </span>
      <h3 className={styles.cardTitle}>{title}</h3>
      <p className={styles.cardText}>{text}</p>
      <span className={styles.cardArrow} aria-hidden="true">
        <Icon name="arrow" />
      </span>
    </a>
  );
}

const APP_ICON: Record<string, IconName> = {
  'app-support-desk': 'support-desk',
  'app-team-operations': 'operations',
};

const APP_FOLDER: Record<string, string> = {
  'app-support-desk': 'apps/support-desk',
  'app-team-operations': 'apps/team-operations',
};

const MARK = '/brand/lathe-mark.png';
const MARK_ALT = 'The Lathe mark: a glossy white slab with two slashes, stacked on a dark slab';

/** The ghost is hand-drawn for this page. Decorative: the scare line says everything. */
function Ghost() {
  return (
    <svg
      className={styles.ghostSvg}
      width="72"
      height="80"
      viewBox="0 0 72 80"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M10 72V36C10 18 22 6 36 6s26 12 26 30v36l-6.500-5.500L49 72l-6.500-5.500L36 72l-6.500-5.500L23 72l-6.500-5.500z"
        fill="currentColor"
      />
      <ellipse cx="27" cy="34" rx="3.500" ry="4.500" className={styles.ghostEye} />
      <ellipse cx="45" cy="34" rx="3.500" ry="4.500" className={styles.ghostEye} />
      <ellipse cx="36" cy="47" rx="4" ry="5" className={styles.ghostEye} />
      <path
        d="M10 44c-5 1-8 5-8 9M62 44c5 1 8 5 8 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Public landing page (task P9-01). Static: no Engine call, no sign-in call.
 * Every statement comes from `content.ts`, which lists its evidence.
 */
export default function LandingPage() {
  return (
    <div className={styles.page}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <TopNav
        label="Main"
        className={styles.nav ?? ''}
        brand={
          <a href="/" className={styles.brand}>
            <Image
              src={MARK}
              alt=""
              width={28}
              height={28}
              className={styles.brandMark}
              unoptimized
            />
            <span>Lathe</span>
          </a>
        }
        items={NAV}
        actions={
          <>
            <LinkButton href={SIGN_IN_URL} variant="ghost" size="nav">
              Sign in
            </LinkButton>
            <LinkButton href={REPO_URL} variant="primary" size="nav">
              View on GitHub
            </LinkButton>
          </>
        }
      />

      <main id="main" className={styles.main}>
        <section id="product" className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{HERO.pill}</p>
            <h1 id="hero-title" className={styles.heroTitle}>
              {HERO.title}
            </h1>
            <p className={styles.heroSub}>{HERO.sub}</p>
            <p className={styles.lead}>{HERO.lead}</p>
            <div className={styles.ctas}>
              <LinkButton href={SIGN_IN_URL} variant="primary">
                Sign in to the Workspace
              </LinkButton>
              <LinkButton href="#how-it-works" variant="ghost">
                See how it works
              </LinkButton>
              {DEMO_VIDEO_URL !== '' && (
                <LinkButton href={DEMO_VIDEO_URL} variant="ghost">
                  Watch demo
                </LinkButton>
              )}
            </div>
          </div>
          <div className={styles.heroArt}>
            <Image
              src={MARK}
              alt={MARK_ALT}
              width={512}
              height={512}
              className={styles.heroMark}
              priority
              unoptimized
            />
          </div>
        </section>

        <section id="how-it-works" className={styles.section} aria-labelledby="how-title">
          <div className={styles.sectionHead}>
            <h2 id="how-title">How it works</h2>
            <p className={styles.sectionLead}>
              Four steps. The agent never sees the gate that judges its work.
            </p>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s.id} className={styles.step}>
                <div className={styles.stepTop}>
                  <IconCircle name={s.icon} />
                  <span className={styles.stepNumber}>{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3 className={styles.stepTitle}>{s.name}</h3>
                <p className={styles.stepText}>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="planted-bug" className={styles.section} aria-labelledby="bug-title">
          <div className={styles.sectionHead}>
            <h2 id="bug-title">The bug we planted</h2>
            <p className={styles.sectionLead}>
              In the demo, Lathe plants a tenant-isolation bug on purpose to prove the gate catches
              it.
            </p>
          </div>
          <article className={styles.fail}>
            <span className={styles.scareGhost}>
              <Ghost />
            </span>
            <header className={styles.failHead}>
              <span className={styles.failGate}>{PLANTED.gate}</span>
              <span className={styles.failTag}>{PLANTED.label}</span>
            </header>
            <p className={styles.failLine}>{PLANTED.scare}</p>
            <ol className={styles.timeline}>
              {PLANTED.timeline.map((item) => (
                <li key={item} className={styles.timelineItem}>
                  <span className={styles.check} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="14" height="14" focusable="false">
                      <path
                        d="m5 12.500 4.500 4.500L19 7.500"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
            <p className={styles.honest}>{PLANTED.honest}</p>
          </article>
          <div className={styles.ctas}>
            <LinkButton href={SIGN_IN_URL} variant="primary">
              Sign in to the Workspace
            </LinkButton>
          </div>
        </section>

        <section id="solutions" className={styles.section} aria-labelledby="apps-title">
          <div className={styles.sectionHead}>
            <h2 id="apps-title">Solutions</h2>
            <p className={styles.sectionLead}>
              Ready-to-use applications built on a shared foundation.
            </p>
          </div>
          <div className={styles.grid2}>
            {APPS.map((a) => (
              <LinkCard
                key={a.id}
                href={`${REPO_URL}/tree/main/${APP_FOLDER[a.id] ?? ''}`}
                icon={APP_ICON[a.id] ?? 'foundation'}
                title={a.title}
                text={a.text}
              />
            ))}
          </div>
        </section>

        <section id="platform" className={styles.section} aria-labelledby="platform-title">
          <div className={styles.sectionHead}>
            <h2 id="platform-title">The Lathe Platform</h2>
            <p className={styles.sectionLead}>
              A modular foundation to build, run and verify multiple applications. Agents and
              verifiers run in separate, short-lived containers.
            </p>
          </div>
          <div className={styles.grid4}>
            {PLATFORM.map((p) => (
              <LinkCard
                key={p.id}
                href={evidenceUrl(p.evidence[0] ?? '')}
                icon={p.icon}
                title={p.title}
                text={p.text}
              />
            ))}
          </div>
        </section>

        <section id="status" className={styles.section} aria-labelledby="status-title">
          <div className={styles.sectionHead}>
            <h2 id="status-title">Status</h2>
            <p className={styles.sectionLead}>{WORKFLOW.text}</p>
          </div>
          <StatusStrip />
        </section>

        <section className={styles.band} aria-label="Built with Kiro">
          <div className={styles.bandCopy}>
            <p className={styles.bandText}>
              Built with Kiro: specs, steering, hooks and custom agents. Kiro also runs inside Lathe
              as the planner, builder and repair agent.
            </p>
          </div>
          <LinkButton href={REPO_URL} variant="primary">
            Explore the repo
          </LinkButton>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <Image
            src={MARK}
            alt=""
            width={32}
            height={32}
            className={styles.footerMark}
            unoptimized
          />
          <span>Lathe</span>
        </div>
        <p className={styles.footerLine}>Mini Software Factory · Kiroween 2026 · MIT</p>
        <nav aria-label="Footer">
          <ul className={styles.footerList}>
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </footer>
    </div>
  );
}
