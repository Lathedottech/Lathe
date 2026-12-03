import type { Metadata } from 'next';
import {
  ButtonLink,
  Card,
  Footer,
  Hero,
  Icon,
  InfoPanel,
  Navbar,
  StepsRow,
} from '../../components/marketing';
import styles from '../../components/marketing/marketing.module.css';
import {
  BRAND,
  BUILT_WITH_KIRO,
  FINAL_CTA,
  FOOTER_COLUMNS,
  HERO,
  KIROWEEN,
  KIRO_LOGO_SRC,
  NAV,
  NAV_ACTIONS,
  SOCIAL,
  SOLUTIONS,
  WORKFLOW,
  type Claim,
} from './content';

export const metadata: Metadata = {
  title: { absolute: 'Lathe: your mini software factory' },
  description: HERO.lead,
};

function ClaimCard({ claim }: { readonly claim: Claim }) {
  return (
    <Card icon={claim.icon} title={claim.title}>
      <p>{claim.text}</p>
    </Card>
  );
}

/**
 * Public landing page (task P9-01). Static: no Engine call, no sign-in, no client JavaScript.
 * Every statement about Lathe comes from `content.ts`.
 */
export default function LandingPage() {
  return (
    <div className={styles.backdrop}>
      <div className={styles.frame}>
        <a href="#main" className={styles.skip}>
          Skip to content
        </a>
        <Navbar
          brand={BRAND.name}
          links={NAV}
          signUp={NAV_ACTIONS.signUp}
          primary={NAV_ACTIONS.primary}
        />

        <main id="main" className={styles.main}>
          <Hero {...HERO} />

          <StepsRow id="how-it-works" title={WORKFLOW.title} steps={WORKFLOW.steps} />

          <section id="solutions" className={styles.solutions} aria-labelledby="solutions-title">
            <div>
              <h2 id="solutions-title" className={styles.solHeading}>
                {SOLUTIONS.title}
              </h2>
              <p className={styles.solText}>{SOLUTIONS.subtitle}</p>
            </div>
            <div className={styles.solGrid}>
              {SOLUTIONS.apps.map((app) => (
                <article key={app.id} className={styles.solCard}>
                  <span className={styles.solIcon}>
                    <Icon name={app.icon} size={18} />
                  </span>
                  <div>
                    <h3 className={styles.solTitle}>{app.title}</h3>
                    <p className={styles.solText}>{app.text}</p>
                  </div>
                </article>
              ))}
            </div>
            <p className={styles.solFoundation}>
              <span className={styles.solFoundationLabel}>{SOLUTIONS.foundation.title}:</span>
              {SOLUTIONS.foundation.chips.map((chip) => (
                <span key={chip.path} className={styles.solPill}>
                  {chip.label}
                </span>
              ))}
            </p>
          </section>

          <InfoPanel
            id="kiroween"
            icon="ghost"
            logo={KIRO_LOGO_SRC}
            title={KIROWEEN.title}
            subtitle={KIROWEEN.subtitle}
          >
            <div className={styles.grid}>
              {KIROWEEN.cards.map((c) => (
                <ClaimCard key={c.id} claim={c} />
              ))}
            </div>
          </InfoPanel>

          <InfoPanel
            id="kiro"
            accent="violet"
            icon="briefcase"
            title={BUILT_WITH_KIRO.title}
            subtitle={BUILT_WITH_KIRO.subtitle}
          >
            <ul className={styles.chips}>
              {BUILT_WITH_KIRO.chips.map((chip) => (
                <li key={chip.path}>
                  <span className={styles.chip}>
                    <span className={styles.chipCheck}>
                      <Icon name="check" size={14} />
                    </span>
                    <span className={styles.chipText}>
                      <span className={styles.chipLabel}>{chip.label}</span>
                      <span className={styles.chipDetail}>{chip.detail}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </InfoPanel>

          <section className={`${styles.final} ${styles.reveal}`} aria-labelledby="final-title">
            <div className={styles.finalText}>
              <h2 id="final-title" className={styles.sectionTitle}>
                {FINAL_CTA.title}
              </h2>
              <p className={styles.sectionSubtitle}>{FINAL_CTA.text}</p>
            </div>
            <div className={styles.heroActions}>
              <ButtonLink href={FINAL_CTA.primary.href} arrow>
                {FINAL_CTA.primary.label}
              </ButtonLink>
              <ButtonLink href={FINAL_CTA.secondary.href} variant="outline">
                {FINAL_CTA.secondary.label}
              </ButtonLink>
            </div>
          </section>
        </main>

        <Footer
          brand={BRAND.name}
          tagline={BRAND.tagline}
          columns={FOOTER_COLUMNS}
          social={SOCIAL}
        />
      </div>
    </div>
  );
}
