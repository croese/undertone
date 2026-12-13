/** End-of-session summary: score, streak, speed, mistakes, and when the item comes back for review. */
import type { SessionSummary as Summary } from '../../../exercises/framework/session';
import type { SessionOutcome } from '../../../srs/items';
import { useNow } from '../../useNow';
import { formatDue, formatSeconds } from './formatDue';
import styles from './Drill.module.css';

const RATING_WORDS = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' } as const;

export function SessionSummary({
  summary,
  outcome,
}: {
  summary: Summary;
  /** Null while saving (or if saving failed). */
  outcome: SessionOutcome | null;
}) {
  const now = useNow();
  const mistakes = new Map<string, number>();
  for (const c of summary.confusions) {
    const label = `${c.expected} → ${c.given}`;
    mistakes.set(label, (mistakes.get(label) ?? 0) + 1);
  }
  return (
    <section className={styles.summary} aria-label="Session summary">
      <p className={styles.score}>
        {summary.correct} / {summary.total} correct
      </p>
      <ul className={styles.facts}>
        <li>Best streak: {summary.bestStreak}</li>
        <li>
          Typical answer time: {formatSeconds(summary.medianMs)}
          {summary.targetMs !== undefined && ` (target ${formatSeconds(summary.targetMs)})`}
        </li>
        {summary.slow > 0 && <li>Right but slow (half credit): {summary.slow}</li>}
        {summary.stretch.asked > 0 && (
          <li>
            Stretch questions (next tier): {summary.stretch.correct} / {summary.stretch.asked}
          </li>
        )}
      </ul>
      {mistakes.size > 0 && (
        <>
          <h3 className={styles.staffLabel}>Mistakes (expected → your answer)</h3>
          <ul className={styles.facts}>
            {[...mistakes].map(([label, n]) => (
              <li key={label}>
                {label}
                {n > 1 ? ` ×${n}` : ''}
              </li>
            ))}
          </ul>
        </>
      )}
      {outcome && (
        <p data-testid="next-review">
          Rated <strong>{RATING_WORDS[outcome.rating]}</strong>. Next review:{' '}
          <strong>{formatDue(outcome.item.card.due, now)}</strong>.
          {outcome.unlocked && ' You unlocked the next tier of this drill.'}
        </p>
      )}
    </section>
  );
}
