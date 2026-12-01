import type { Metadata } from 'next';
import Image from 'next/image';
import { Badge, TopNav } from '../../components/ui';
import {
  APPS,
  DEMO_VIDEO_URL,
  FOOTER_LINKS,
  GHOST_LINE,
  HERO,
  KIRO,
  NAV,
  PLANTED,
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
  title: { absolute: HERO.metaTitle },
  description: HERO.metaDescription,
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

const MARK = '/brand/lathe-mark.png';
const MARK_ALT = 'The Lathe mark: a glossy white slab with two slashes, stacked on a dark slab';

function Mark({
  size,
  className,
  priority,
}: {
  size: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={MARK}
      alt={MARK_ALT}
      width={size}
      height={size}
      className={className}
      priority={priority === true}
      unoptimized
    />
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
              width={36}
              height={36}
              className={styles.brandMark}
              unoptimized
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
        <section id="product" className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{HERO.pill}</p>
            <h1 id="hero-title" className={styles.heroTitle}>
              {HERO.title}
            </h1>
            <p className={styles.heroSub}>{HERO.sub}</p>
            <p className={styles.lead}>{HERO.lead}</p>
            <div className={styles.ctas}>
              <LinkButton href="#how-it-works" primary>
                See how it works
              </LinkButton>
              <LinkButton href={SIGN_IN_URL}>Sign in to the Workspace</LinkButton>
              {DEMO_VIDEO_URL !== '' && <LinkButton href={DEMO_VIDEO_URL}>Watch demo</LinkButton>}
            </div>
            <p className={styles.notice} role="note">
              {HERO.notice}
            </p>
          </div>
          <div className={styles.heroArt}>
            <Mark size={512} className={styles.heroMark} priority />
            <Image
              src={MARK}
              alt=""
              aria-hidden="true"
              width={512}
              height={512}
              className={styles.heroReflection}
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
            {STEPS.map((s) => (
              <li key={s.id} className={styles.step}>
                <div className={styles.cardHead}>
                  <span className={styles.stepIcon}>
                    <Icon name={s.icon} />
                  </span>
                  <StatusBadge status={s.status} />
                </div>
                <h3 className={styles.cardTitle}>{s.name}</h3>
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
            <div className={styles.fog} aria-hidden="true" />
            <header className={styles.failHead}>
              <span className={styles.failGate}>{PLANTED.gate}</span>
              <span className={styles.failTag}>{PLANTED.label}</span>
            </header>
            <p className={styles.failBody}>
              <span className={styles.failGhost}>
                <Icon name="ghost" />
              </span>
              <span className={styles.failLine}>{PLANTED.scare}</span>
            </p>
          </article>
          <article className={styles.resolve}>
            <div className={styles.cardHead}>
              <h3 className={styles.cardTitle}>{WORKFLOW.title}</h3>
              <StatusBadge status={WORKFLOW.status} />
            </div>
            <p className={styles.resolveText}>{PLANTED.resolution}</p>
            <p className={styles.cardText}>{WORKFLOW.text}</p>
            <Evidence items={WORKFLOW.evidence} />
          </article>
          <div className={styles.ctas}>
            <LinkButton href="#how-it-works" primary>
              See how it works
            </LinkButton>
            <LinkButton href={SIGN_IN_URL}>Sign in to the Workspace</LinkButton>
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
              <GlassCard key={p.id} claim={p} icon={p.icon} />
            ))}
          </div>
          <a href={`${REPO_URL}/blob/main/ARCHITECTURE.md`} className={styles.cardLink}>
            Read the architecture
            <Icon name="arrow" />
          </a>
        </section>

        <section className={styles.band} aria-labelledby="kiro-title">
          <Mark size={96} className={styles.bandMark} />
          <div className={styles.bandCopy}>
            <div className={styles.cardHead}>
              <h2 id="kiro-title">{KIRO.title}</h2>
              <StatusBadge status={KIRO.status} />
            </div>
            <p className={styles.cardText}>{KIRO.text}</p>
            <Evidence items={KIRO.evidence} />
          </div>
          <LinkButton href={REPO_URL} primary>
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
