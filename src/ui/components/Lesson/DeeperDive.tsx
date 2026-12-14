/** "Deeper dive" (PLAN §8 lesson structure): optional material, collapsed until opened. */
import type { ReactNode } from 'react';
import styles from './Lesson.module.css';

export function DeeperDive({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <details className={styles.deeper}>
      <summary>Deeper dive{title ? `: ${title}` : ''}</summary>
      {children}
    </details>
  );
}
