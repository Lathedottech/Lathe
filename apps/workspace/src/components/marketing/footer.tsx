import { Icon } from './icons';
import { LogoMark } from './logo';
import styles from './marketing.module.css';

export interface FooterColumn {
  readonly title: string;
  readonly links: readonly { readonly label: string; readonly href: string }[];
}

export interface FooterProps {
  readonly brand: string;
  readonly tagline: string;
  readonly columns: readonly FooterColumn[];
  readonly social: readonly {
    readonly label: string;
    readonly href: string;
    readonly icon: 'github';
  }[];
}

export function Footer({ brand, tagline, columns, social }: FooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerBrand}>
        <a href="/" className={styles.brand}>
          <LogoMark size={48} />
          <span className={styles.brandText}>
            <span className={styles.wordmark}>{brand}</span>
            <span className={styles.brandSub}>Mini Software Factory</span>
          </span>
        </a>
        <p className={styles.footerTagline}>{tagline}</p>
      </div>

      <nav aria-label="Footer" className={styles.footerColumns}>
        {columns.map((c) => (
          <div key={c.title} className={styles.footerColumn}>
            <h2 className={styles.footerHeading}>{c.title}</h2>
            <ul>
              {c.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={styles.footerLink}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <ul className={styles.social} aria-label="Elsewhere">
        {social.map((s) => (
          <li key={s.href}>
            <a href={s.href} className={styles.socialLink}>
              <Icon name={s.icon} size={18} label={s.label} />
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
