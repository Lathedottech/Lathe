import { Icon } from './icons';
import { LogoMark } from './logo';
import { ButtonLink } from './parts';
import styles from './marketing.module.css';

export interface NavLink {
  readonly href: string;
  readonly label: string;
}

export interface NavbarProps {
  readonly brand: string;
  readonly links: readonly NavLink[];
  readonly signUp: NavLink;
  readonly primary: NavLink;
}

/**
 * Top navigation. On narrow screens the links move into a native `<details>` menu, which
 * opens and closes without JavaScript and works with the keyboard.
 */
export function Navbar({ brand, links, signUp, primary }: NavbarProps) {
  return (
    <header className={styles.navbar}>
      <a href="/" className={styles.brand}>
        <LogoMark size={64} />
        <span className={styles.brandText}>
          <span className={styles.wordmark}>{brand}</span>
          <span className={styles.brandSub}>Mini Software Factory</span>
        </span>
      </a>

      <nav aria-label="Main" className={styles.navLinks}>
        <ul>
          {links.map((l) => (
            <li key={l.label}>
              <a href={l.href} className={styles.navLink}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className={styles.navActions}>
        <ButtonLink href={signUp.href} variant="whiteOutline">
          {signUp.label}
        </ButtonLink>
        <ButtonLink href={primary.href}>{primary.label}</ButtonLink>
      </div>

      <details className={styles.navMenu}>
        <summary className={styles.navMenuButton}>
          <Icon name="menu" size={20} />
          <span className="visually-hidden">Menu</span>
        </summary>
        <nav aria-label="Main, small screens" className={styles.navMenuPanel}>
          <ul>
            {links.map((l) => (
              <li key={l.label}>
                <a href={l.href} className={styles.navLink}>
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <a href={signUp.href} className={styles.navLink}>
                {signUp.label}
              </a>
            </li>
          </ul>
        </nav>
      </details>
    </header>
  );
}
