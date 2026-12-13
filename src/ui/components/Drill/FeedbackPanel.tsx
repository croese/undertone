/**
 * Feedback after each answer (PLAN §6): right or wrong in words and a symbol (not colour alone), the
 * explanation, the correct answer on a staff, the user's notes with mistakes marked, and a button to
 * hear the answer. "Next" takes focus, so Enter moves on.
 */
import { useEffect, useRef } from 'react';
import type { CheckResult } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Drill.module.css';

export function FeedbackPanel({
  result,
  last,
  onPlay,
  onNext,
}: {
  result: CheckResult;
  /** The last question: the button says "Finish". */
  last: boolean;
  onPlay: () => void;
  onNext: () => void;
}) {
  const next = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    next.current?.focus({ preventScroll: true });
    // Bring the whole panel into view above the piano dock (scroll-margin-bottom in the CSS).
    panel.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, []);
  const { feedback } = result;
  return (
    <section
      ref={panel}
      className={styles.feedback}
      data-result={result.correct ? 'correct' : 'wrong'}
      aria-live="polite"
      aria-label="Feedback"
    >
      <p className={styles.verdict}>
        <span aria-hidden="true">{result.correct ? '✓' : '✗'}</span>{' '}
        {result.correct ? 'Correct' : 'Not quite'}
      </p>
      <p className={styles.message}>{feedback.message}</p>
      <div className={styles.feedbackStaves}>
        <div>
          <h3 className={styles.staffLabel}>Answer</h3>
          <Staff
            clef={feedback.answer.clef}
            keySignature={feedback.answer.keySignature}
            columns={feedback.answer.columns}
            width={260}
            label="Correct answer"
          />
        </div>
        {feedback.given && !result.correct && (
          <div>
            <h3 className={styles.staffLabel}>Yours (wrong notes marked)</h3>
            <Staff
              clef={feedback.given.clef}
              keySignature={feedback.given.keySignature}
              columns={feedback.given.columns}
              width={260}
              label="Your answer"
            />
          </div>
        )}
      </div>
      <div className={styles.row}>
        <Button onClick={onPlay}>▶ Hear the answer</Button>
        <Button ref={next} variant="primary" onClick={onNext}>
          {last ? 'Finish' : 'Next'}
        </Button>
      </div>
    </section>
  );
}
