import type { Metadata } from 'next';
import { Badge, TopNav } from '../../components/ui';
import {
  APPS,
  DEMO_VIDEO_URL,
  FOOTER_LINKS,
  GHOST_LINE,
  HERO,
  KIRO,
  KIRO_USAGE_URL,
  NAV,
  PLATFORM,
  REPO_URL,
  SIGN_IN_URL,
  STATUS_LABEL,
  STEPS,
  WORKFLOW,
  evidenceUrl,
  type Claim,
  type ClaimStatus,
} from './content';
import { Icon, type IconName } from './icons';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Lathe: AI agents build code, Lathe grades it' },
  description: HERO.lead,
};

function StatusBadge({ status }: { status: ClaimStatus }) {
  return (
    <span className={styles.status} data-status={status}>
      <Badge tone={status === 'built' ? 'accent' : 'neutral'}>{STATUS_LABEL[status]}</Badge>
    </span>
  );
}

function Evidence({ items }: { items: readonly string[] }) {
  return (
    <details className={styles.evidence}>
      <summary>Evidence</summary>
      <ul>
        {items.map((e) => (
          <li key={e}>
            <a href={evidenceUrl(e)}>
              {e.startsWith('https://') ? e.replace(`${REPO_URL}/`, '') : e}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function LinkButton({
  href,
  primary,
  children,
}: {
  href: string;
  primary?: boolean;
  children: string;
}) {
  return (
    <a href={href} className={primary ? styles.ctaPrimary : styles.ctaSecondary}>
      {children}
    </a>
  );
}

function IconTile({ name }: { name: IconName }) {
  return (
    <span className={styles.iconTile}>
      <Icon name={name} />
    </span>
  );
}

function GlassCard({ claim, icon }: { claim: Claim; icon: IconName }) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <IconTile name={icon} />
        <StatusBadge status={claim.status} />
      </div>
      <h3 className={styles.cardTitle}>{claim.title}</h3>
      <p className={styles.cardText}>{claim.text}</p>
      <Evidence items={claim.evidence} />
    </article>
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
            <img
              src="/brand/lathe-mark.svg"
              alt=""
              width={32}
              height={33}
              className={styles.brandMark}
            />
            <span>Lathe</span>
          </a>
        }
        items={NAV}
        actions={
          <>
            <LinkButton href={SIGN_IN_URL}>Sign in</LinkButton>
            <LinkButton href={REPO_URL} primary>
              View on GitHub
            </LinkButton>
          </>
        }
      />

      <main id="main" className={styles.main}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{HERO.badge}</p>
            <h1 id="hero-title" className={styles.heroTitle}>
              {HERO.title}
            </h1>
            <p className={styles.lead}>{HERO.lead}</p>
            <div className={styles.ctas}>
              <LinkButton href={REPO_URL} primary>
                View on GitHub
              </LinkButton>
              <LinkButton href="#how-it-works">See how it works</LinkButton>
              {DEMO_VIDEO_URL !== '' && <LinkButton href={DEMO_VIDEO_URL}>Watch demo</LinkButton>}
            </div>
            <p className={styles.notice} role="note">
              {HERO.notice}
            </p>
          </div>
          <div className={styles.heroArt}>
            <img
              src="/brand/lathe-mark.svg"
              alt="The Lathe mark: a white slab with two slashes, stacked on a violet slab"
              width={360}
              height={366}
              className={styles.heroMark}
              fetchPriority="high"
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
                <div className={styles.cardHead}>
                  <IconTile name={s.icon} />
                  <StatusBadge status={s.status} />
                </div>
                <h3 className={styles.cardTitle}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {i + 1}.{' '}
                  </span>
                  {s.name}
                </h3>
                <p className={styles.cardText}>{s.text}</p>
                <Evidence items={s.evidence} />
              </li>
            ))}
          </ol>
          <p className={styles.ghost} role="note">
            <span className={styles.ghostIcon}>
              <Icon name="ghost" />
            </span>
            <span>{GHOST_LINE}</span>
          </p>
          <article className={styles.loop}>
            <div className={styles.cardHead}>
              <h3 className={styles.cardTitle}>{WORKFLOW.title}</h3>
              <StatusBadge status={WORKFLOW.status} />
            </div>
            <p className={styles.cardText}>{WORKFLOW.text}</p>
            <Evidence items={WORKFLOW.evidence} />
          </article>
        </section>

        <section id="product" className={styles.section} aria-labelledby="apps-title">
          <div className={styles.sectionHead}>
            <h2 id="apps-title">Built on one foundation</h2>
            <p className={styles.sectionLead}>
              Two different apps share the same sign-in, organizations, permissions and tenant
              isolation.
            </p>
          </div>
          <div className={styles.grid2}>
            {APPS.map((a) => (
              <div key={a.id} className={styles.appWrap}>
                <GlassCard claim={a} icon={APP_ICON[a.id] ?? 'foundation'} />
                <a
                  href={`${REPO_URL}/tree/main/${APP_FOLDER[a.id] ?? ''}`}
                  className={styles.cardLink}
                >
                  Read the {a.title} code
                  <Icon name="arrow" />
                </a>
              </div>
            ))}
          </div>
        </section>

        <section id="architecture" className={styles.section} aria-labelledby="platform-title">
          <div className={styles.sectionHead}>
            <h2 id="platform-title">The Lathe platform</h2>
            <p className={styles.sectionLead}>
              A TypeScript modular monolith. Agents and verifiers run in separate, short-lived
              containers.
            </p>
          </div>
          <div className={styles.grid4}>
            {PLATFORM.map((p) => (
              <GlassCard key={p.id} claim={p} icon={p.icon} />
            ))}
          </div>
          <a href={`${REPO_URL}/blob/main/ARCHITECTURE.md`} className={styles.cardLink}>
            Read the architecture
            <Icon name="arrow" />
          </a>
        </section>

        <section className={styles.band} aria-labelledby="kiro-title">
          <img
            src="/brand/lathe-mark.svg"
            alt=""
            width={72}
            height={73}
            className={styles.bandMark}
          />
          <div className={styles.bandCopy}>
            <div className={styles.cardHead}>
              <h2 id="kiro-title">{KIRO.title}</h2>
              <StatusBadge status={KIRO.status} />
            </div>
            <p className={styles.cardText}>{KIRO.text}</p>
            <Evidence items={KIRO.evidence} />
          </div>
          <LinkButton href={KIRO_USAGE_URL} primary>
            See how we used Kiro
          </LinkButton>
        </section>
      </main>

      <footer className={styles.footer}>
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
