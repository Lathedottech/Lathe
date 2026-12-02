import type { ReactNode } from 'react';
import type { IconName } from '../../app/(marketing)/content';
import { Icon, type IconKey } from './icons';
import styles from './marketing.module.css';

/**
 * Small building blocks of the marketing page. Server components only: no state, no effects,
 * no client JavaScript. Hover and scroll effects are CSS.
 */

export function IconTile({ name }: { readonly name: IconName }) {
  return (
    <span className={styles.iconTile}>
      <Icon name={name} size={30} />
    </span>
  );
}

export interface CardProps {
  readonly icon?: IconName;
  readonly title: string;
  readonly children: ReactNode;
  /** Heading level, to keep the page outline correct. */
  readonly level?: 3 | 4;
}

/** A glass card. Lifts and takes a violet border on hover and on keyboard focus inside it. */
export function Card({ icon, title, children, level = 3 }: CardProps) {
  const Heading = `h${level}` as const;
  return (
    <article className={styles.card}>
      {icon !== undefined && (
        <div className={styles.cardHead}>
          <IconTile name={icon} />
        </div>
      )}
      <Heading className={styles.cardTitle}>{title}</Heading>
      <div className={styles.cardBody}>{children}</div>
    </article>
  );
}

export interface InfoPanelProps {
  readonly id?: string;
  /** Icon drawn in the panel's heading tile. */
  readonly icon: IconName;
  /** An image src that replaces the icon in the heading tile, for a brand mark. */
  readonly logo?: string;
  readonly title: string;
  readonly subtitle: string;
  /** Violet accents for the icon tile and check marks. Other panels use silver. */
  readonly accent?: 'violet';
  readonly children: ReactNode;
}

/** A large glass panel with a heading row, for the Kiroween, Kiro and checklist sections. */
export function InfoPanel({ id, icon, logo, title, subtitle, accent, children }: InfoPanelProps) {
  const headingId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  const accentClass = accent === 'violet' ? styles.panelViolet : '';
  return (
    <section
      id={id}
      className={`${styles.panel} ${accentClass} ${styles.reveal}`}
      aria-labelledby={headingId}
    >
      <div className={styles.panelHead}>
        {logo !== undefined ? (
          <img src={logo} width={64} height={64} alt="" className={styles.panelLogo} />
        ) : (
          <span className={styles.panelIcon}>
            <Icon name={icon} size={34} />
          </span>
        )}
        <div className={styles.panelText}>
          <h2 id={headingId} className={styles.panelTitle}>
            {title}
          </h2>
          <p className={styles.panelSubtitle}>{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
export interface ButtonLinkProps {
  readonly href: string;
  readonly children: ReactNode;
  readonly variant?: 'solid' | 'outline' | 'ghost' | 'whiteOutline';
  readonly arrow?: boolean;
}

/** A link styled as a button. Navigation stays a link, so it works without JavaScript. */
export function ButtonLink({ href, children, variant = 'solid', arrow = false }: ButtonLinkProps) {
  return (
    <a href={href} className={`${styles.button} ${styles[variant]}`}>
      {children}
      {arrow && <Icon name="arrow-right" size={16} className={styles.buttonArrow} />}
    </a>
  );
}

/** A control that is shown but cannot be used yet. Not a link, so it cannot send anyone anywhere. */
export function DisabledButton({
  children,
  note,
  icon,
}: {
  readonly children: ReactNode;
  readonly note: string;
  readonly icon?: IconKey;
}) {
  return (
    <span className={`${styles.button} ${styles.outline} ${styles.disabled}`} aria-disabled="true">
      {icon !== undefined && <Icon name={icon} size={16} />}
      {children}
      <span className="visually-hidden"> ({note})</span>
    </span>
  );
}
