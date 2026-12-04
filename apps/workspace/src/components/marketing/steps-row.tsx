import type { IconName } from '../../app/(marketing)/content';
import { Icon } from './icons';
import styles from './marketing.module.css';

export interface Step {
  readonly name: string;
  readonly icon: IconName;
  readonly text: string;
}

export interface StepsRowProps {
  readonly id: string;
  /** Accessible name of the section. No heading is shown. */
  readonly title: string;
  readonly steps: readonly Step[];
}

/** The loop's steps in one row, separated by thin dividers. Stacks on narrow screens. */
export function StepsRow({ id, title, steps }: StepsRowProps) {
  return (
    <section id={id} className={`${styles.section} ${styles.reveal}`} aria-label={title}>
      <ol className={styles.steps}>
        {steps.map((s, i) => (
          <li key={s.name} className={styles.step}>
            <span className={styles.stepIcon}>
              <Icon name={s.icon} size={34} />
            </span>
            <span className={styles.stepName}>
              <span className="visually-hidden">Step {i + 1}: </span>
              {s.name}
            </span>
            <span className={styles.stepText}>{s.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
