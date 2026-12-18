/**
 * Lesson widget, ch. 24–25 (M8d): an original piece in a binary, ternary, sonata or rondo form (`content/forms.ts`,
 * built by `exercises/forms.ts` from the M8b phrase library). A timeline of its sections (repeats played), phrases,
 * keys and cadences follows playback; click a section to hear just that one. A small form is also on a staff, as
 * written, with repeat signs, phrase letters, cadences and numerals (each new key named where it starts), the
 * phrase sounding now highlighted. Under it, why it's the form it is. `quiz` hides the analysis until "Show the
 * form": a small form's phrases are numbered in the order they're played and its score written out, with no
 * sections or repeat signs; a large form's large sections are numbered. `numbered="sections"` numbers a small form's
 * sections instead, as written with its repeat signs: for a quiz about its halves, when the lesson has already said
 * whether it's binary or ternary.
 *
 * <FormPiece piece="rounded-binary" keyName="F major" />
 * <FormPiece piece="sonata" quiz />
 * <FormPiece piece="simple-binary" quiz numbered="sections" caption="Listen to section 1. Could the piece end there?" />
 */
import { useMemo, useState } from 'react';
import { formPiece } from '../../../content/forms';
import { explainLargeForm, explainSmallForm, smallFormName } from '../../../engine/form';
import { formatKey } from '../../../engine/key';
import { spanAt } from '../../../engine/timeline';
import {
  buildForm,
  FORM_QUARTER_SECONDS,
  formLines,
  formSections,
  formSound,
  formTimeline,
  LARGE_QUARTER_SECONDS,
  largeSections,
  playedPiece,
  playedSections,
} from '../../../exercises/forms';
import { keyOf } from '../../../exercises/motives';
import { PHRASE_BARS } from '../../../exercises/phrases';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import styles from './Lesson.module.css';

export interface FormPieceProps {
  /** An id from `content/forms.ts`. */
  piece: string;
  keyName?: string;
  /** Show the score (default: for a small form, not for a large one). */
  staff?: boolean;
  /** Hide the analysis until asked, numbering a small form's phrases as played (or its sections; see `numbered`). */
  quiz?: boolean;
  /** For a small form's quiz: number its phrases as played (default) or its sections, as written. */
  numbered?: 'phrases' | 'sections';
  caption?: string;
}

/** The book's name for the piece's form, and why. */
function explain(piece: ReturnType<typeof buildForm>, large: boolean): string {
  if (large) return explainLargeForm(largeSections(piece));
  const sections = formSections(piece);
  // A compound form (more than three sections) is explained by its lesson.
  if (sections.length > 3) return '';
  const name = smallFormName(sections);
  return `${explainSmallForm(sections)}${name ? ` In full: ${name}.` : ''}`;
}

export function FormPiece({
  piece: id,
  keyName = 'C major',
  staff,
  quiz = false,
  numbered = 'phrases',
  caption,
}: FormPieceProps) {
  const data = formPiece(id);
  if (!data) throw new Error(`No form piece "${id}"`);
  const large = !!data.large;
  const [shown, setShown] = useState(!quiz);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const piece = useMemo(() => buildForm(data.text, k), [data.text, k]);
  const qs = large ? LARGE_QUARTER_SECONDS : FORM_QUARTER_SECONDS;
  const timeline = useMemo(
    () => formTimeline(piece, { reveal: shown, large, quarterSeconds: qs, numbered }),
    [piece, shown, large, qs, numbered],
  );
  const sound = useMemo(() => formSound(piece, qs), [piece, qs]);
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const playing = beat !== null;
  const first = timeline.rows[0];
  const showStaff = staff ?? !large;

  // Before "Show the form", the score is written out as played, its phrases numbered, with no sections or repeat
  // signs, so its shape doesn't give the form away (PR 23 review); then as written.
  const written = shown || large || numbered === 'sections';
  const score = useMemo(() => (written ? piece : playedPiece(piece)), [written, piece]);
  // The phrase sounding now (as written, a repeat sounds its section's phrases again; as played, in order).
  const now = useMemo(() => {
    if (beat === null) return -1;
    if (!written)
      return score.phrases.findIndex((p) => beat >= p.start && beat < p.start + p.beats);
    const o = playedSections(piece).find((x) => beat >= x.start && beat < x.start + x.s.beats);
    if (!o) return -1;
    const at = o.s.start + (beat - o.start);
    return piece.phrases.findIndex((p) => at >= p.start && at < p.start + p.beats);
  }, [beat, piece, score, written]);
  const lines = useMemo(
    () =>
      showStaff
        ? formLines(score, {
            ...(shown
              ? { sections: 'letters' as const }
              : numbered === 'sections'
                ? { sections: 'numbers' as const }
                : {}),
            phraseLabels: shown ? 'letters' : 'numbers',
            cadences: shown,
            numerals: true,
            marked: now >= 0 ? [now] : [],
          })
        : [],
    [score, shown, now, showStaff, numbered],
  );
  const playSpan = (i: number) => {
    const s = first?.spans[i];
    if (s) play(sound, { from: s.start * qs, to: s.end * qs });
  };
  const why = useMemo(() => explain(piece, large), [piece, large]);
  const label = `${caption ?? `A piece in ${formatKey(k)}`}${shown ? '' : large || numbered === 'sections' ? ' (sections numbered)' : ' (phrases numbered)'}`;
  return (
    <figure className={styles.example}>
      <FormTimeline
        timeline={timeline}
        beat={beat}
        onSelect={playSpan}
        marked={first && beat !== null ? [spanAt(first, beat)] : []}
        label={label}
      />
      <p>
        {playing ? (
          <Button onClick={stop}>■ Stop</Button>
        ) : (
          <Button
            onClick={() => {
              play(sound);
            }}
          >
            ▶ Play the piece
          </Button>
        )}
        {!shown && (
          <>
            {' '}
            <Button
              onClick={() => {
                setShown(true);
              }}
            >
              Show the form
            </Button>
          </>
        )}
      </p>
      {showStaff && (
        <div className={styles.staffWrap}>
          <Staff
            clef="treble"
            keySignature={k}
            columns={[]}
            lines={lines}
            barsPerSystem={PHRASE_BARS}
            fitBars
            label={`The piece as ${written ? 'written' : 'played'}, a phrase a line${shown ? ', with its cadences' : ''}`}
          />
        </div>
      )}
      {shown && why && <p className={styles.caption}>{why}</p>}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
