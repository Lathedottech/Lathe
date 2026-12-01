import type { Metadata } from 'next';
import { BrandMark } from '../../components/brand';
import { SignInForm } from './sign-in-form';
import styles from './sign-in.module.css';
export const metadata: Metadata = { title: 'Sign in' };
export default function SignInPage() {
  return (
    <main className={`theme-mono ${styles.page}`} id="main">
      <div className={styles.column}>
        <div className={styles.card}>
          <div className={styles.brand}>
            <BrandMark size={64} />
            <h1>Sign in to Lathe</h1>
            <p className={styles.tagline}>Mini Software Factory</p>
          </div>
          <SignInForm />
        </div>
        <p className={styles.hint}>
          <svg
            width="16"
            height="18"
            viewBox="0 0 32 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M4 32V16C4 8.8 9.2 4 16 4s12 4.8 12 12v16l-4-3-4 3-4-3-4 3-4-3z" />
          </svg>
          Demo accounts are set up by your operator.
        </p>
      </div>
    </main>
  );
}
