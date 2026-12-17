/**
 * Feedback after each answer (PLAN §6): right or wrong in words and a symbol (not colour alone), the
 * explanation, the correct answer on a staff, the user's notes with mistakes marked, and a button to
 * hear the answer (and save it as MIDI). "Next" takes focus, so Enter moves on.
 */
import { useEffect, useRef } from 'react';
import type { CheckResult } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { MidiExport } from '../MidiExport/MidiExport';
import { Staff } from '../Staff/Staff';
import { TapTimeline } from '../Tap/TapTimeline';
import { exportNotes } from './exportNotes';
import { formatSeconds } from './formatDue';
import { staffWidth } from './playRange';
import styles from './Drill.module.css';

export function FeedbackPanel({
  result,
  title,
  slowTargetMs,
  last,
  onPlay,
  onNext,
}: {
  result: CheckResult;
  /** Names the MIDI export, e.g. the drill's title. */
  title: string;
  /** Set when the answer was right but slower than this target: it counts half (timed drills). */
  slowTargetMs?: number;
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
  const notes = exportNotes(feedback.audio, feedback.context, feedback.answer, feedback.timed);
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
        {result.correct && slowTargetMs !== undefined && (
          <span className={styles.slow}>
            {' '}
            · slower than the {formatSeconds(slowTargetMs)} target, so it counts half
          </span>
        )}
      </p>
      <p className={styles.message}>{feedback.message}</p>
      {feedback.taps && <TapTimeline taps={feedback.taps} />}
      <div className={styles.feedbackStaves}>
        <div>
          <h3 className={styles.staffLabel}>Answer</h3>
          <Staff
            clef={feedback.answer.clef}
            keySignature={feedback.answer.keySignature}
            columns={feedback.answer.columns}
            lines={feedback.answer.lines}
            rhythm={feedback.answer.rhythm}
            width={staffWidth(feedback.answer, 260)}
            label="Correct answer"
          />
        </div>
        {feedback.given && !result.correct && (
          <div>
            <h3 className={styles.staffLabel}>
              Yours ({feedback.given.rhythm ? 'problems' : 'wrong notes'} marked)
            </h3>
            <Staff
              clef={feedback.given.clef}
              keySignature={feedback.given.keySignature}
              columns={feedback.given.columns}
              lines={feedback.given.lines}
              rhythm={feedback.given.rhythm}
              width={staffWidth(feedback.given, 260)}
              label="Your answer"
            />
          </div>
        )}
      </div>
      <div className={styles.row}>
        {(feedback.audio.length > 0 || feedback.timed) && (
          <Button onClick={onPlay}>▶ Hear the answer</Button>
        )}
        {notes && <MidiExport title={`${title}: answer`} notes={() => notes} />}
        <Button ref={next} variant="primary" onClick={onNext}>
          {last ? 'Finish' : 'Next'}
        </Button>
      </div>
    </section>
  );
}
