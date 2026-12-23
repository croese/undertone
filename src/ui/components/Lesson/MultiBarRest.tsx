/** Several silent bars written as one long rest, as in an orchestral part: <MultiBarRest bars="8" caption="…" />. */
import { useMemo } from 'react';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

export function MultiBarRest({ bars, caption }: { bars: string; caption: string }) {
  const rhythm = useMemo(() => ({ restBars: Number(bars) }), [bars]);
  return (
    <figure className={styles.example}>
      <LabelledStaff clef="treble" columns={[]} rhythm={rhythm} width={260} label={caption} />
      <figcaption className={styles.caption}>{caption}</figcaption>
    </figure>
  );
}
