/**
 * Feedback after each answer (PLAN §6): right or wrong in words and a symbol (not colour alone), the
 * explanation, the correct answer on a staff, the user's notes with mistakes marked, and a button to
 * hear the answer (and save it as MIDI). "Next" takes focus, so Enter moves on.
 */
import { useEffect, useRef } from 'react';
import type { CheckResult, Notation } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { LabelledStaff } from '../Lesson/LabelledStaff';
import { MidiExport } from '../MidiExport/MidiExport';
import { Staff } from '../Staff/Staff';
import type { NoteMark } from '../Staff/types';
import { StepGrid } from '../StepGrid/StepGrid';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayhead } from '../Timeline/usePlayback';
import { TapTimeline } from '../Tap/TapTimeline';
import { exportNotes } from './exportNotes';
import { formatSeconds } from './formatDue';
import { staffWidth } from './playRange';
import styles from './Drill.module.css';

/** The answer on a staff; with `labels` (M10), the chords' numerals under it. */
function FeedbackStaff({ notation, label }: { notation: Notation; label: string }) {
  if (notation.labels) {
    const marks = notation.columns.flatMap((c, i) =>
      c.notes.flatMap((n, v): [string, NoteMark][] =>
        n.mark ? [[`${String(i)}:${String(v)}`, n.mark]] : [],
      ),
    );
    return (
      <LabelledStaff
        clef={notation.clef}
        keySignature={notation.keySignature}
        columns={notation.columns.map((c) => c.notes.map((n) => n.pitch))}
        under={notation.labels}
        marks={new Map(marks)}
        // Room for "ii°⁶ ✗" under each chord.
        width={110 + notation.columns.length * 52}
        label={label}
      />
    );
  }
  return (
    <Staff
      clef={notation.clef}
      keySignature={notation.keySignature}
      columns={notation.columns}
      lines={notation.lines}
      rhythm={notation.rhythm}
      width={staffWidth(notation, 260)}
      label={label}
      {...(notation.barsPerSystem ? { barsPerSystem: notation.barsPerSystem } : {})}
    />
  );
}

export function FeedbackPanel({
  result,
  title,
  slowTargetMs,
  last,
  onPlay,
  onNext,
  playedAt = null,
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
  /** When the answer's timed sound started playing (performance ms): its timeline follows it (M8b). */
  playedAt?: number | null;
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
  const beat = usePlayhead(feedback.timeline, playedAt);
  // A timeline answer (M8b, forms) may have no notes to show: then there's no staff.
  const answerStaff = !(
    feedback.timeline &&
    feedback.answer.columns.length === 0 &&
    !feedback.answer.lines
  );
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
      {feedback.grid && (
        <StepGrid grid={feedback.grid} beat={beat} label="The pattern, step by step" />
      )}
      {feedback.timeline && (
        <FormTimeline timeline={feedback.timeline} beat={beat} label="The analysis" />
      )}
      <div className={styles.feedbackStaves}>
        {answerStaff && (
          <div className={feedback.answer.lines ? styles.wide : undefined}>
            <h3 className={styles.staffLabel}>Answer</h3>
            <FeedbackStaff notation={feedback.answer} label="Correct answer" />
          </div>
        )}
        {feedback.given && !result.correct && (
          <div className={feedback.given.lines ? styles.wide : undefined}>
            <h3 className={styles.staffLabel}>
              Yours (
              {feedback.given.labels
                ? 'mistakes'
                : feedback.given.rhythm
                  ? 'problems'
                  : 'wrong notes'}{' '}
              marked)
            </h3>
            <FeedbackStaff notation={feedback.given} label="Your answer" />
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
