import type { Metadata } from 'next';
import { BrandMark } from '../../components/brand';
import { SignInForm } from './sign-in-form';
import styles from './sign-in.module.css';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <main className={`theme-mono ${styles.page}`} id="main">
      <div className={styles.card}>
        <div className={styles.brand}>
          <BrandMark size={56} />
          <p className={styles.brandName}>Lathe · Mini Software Factory</p>
        </div>
        <h1>Sign in to Lathe</h1>
        <p className={styles.lede}>Use the operator account your organization gave you.</p>
        <SignInForm />
      </div>
    </main>
  );
}
