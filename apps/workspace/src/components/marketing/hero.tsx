import { Icon } from './icons';
import { LogoMark } from './logo';
import { ButtonLink, DisabledButton } from './parts';
import styles from './marketing.module.css';

export interface HeroProps {
  readonly badge: string;
  readonly title: string;
  readonly lead: string;
  readonly primary: { readonly label: string; readonly href: string };
  readonly secondary: { readonly label: string };
}

/** Two columns: the pitch on the left, the floating logo on the right. */
export function Hero({ badge, title, lead, primary, secondary }: HeroProps) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroCopy}>
        <p className={styles.badge}>
          <Icon name="sparkles" size={14} />
          {badge}
        </p>
        <h1 id="hero-title" className={styles.heroTitle}>
          {title}
        </h1>
        <p className={styles.heroLead}>{lead}</p>
        <div className={styles.heroActions}>
          <ButtonLink href={primary.href} arrow>
            {primary.label}
          </ButtonLink>
          <DisabledButton note="coming soon" icon="play">
            {secondary.label}
          </DisabledButton>
        </div>
      </div>

      <div className={styles.heroVisual} aria-hidden="true">
        <div className={styles.heroGlow} />
        <div className={styles.heroFloat}>
          <LogoMark size={440} className={styles.heroCube} />
        </div>
        <svg
          className={styles.heroStreak}
          viewBox="0 0 600 120"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path d="M0 96 C 160 40, 440 40, 600 96" className={styles.heroStreakPath} />
        </svg>
      </div>
    </section>
  );
}
