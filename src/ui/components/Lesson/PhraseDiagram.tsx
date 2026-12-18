/**
 * Lesson widget, ch. 13 (M8b): phrases in combination. The phrases (`exercises/phrases.ts`, built from the
 * openings and endings in `content/phrases.ts`) on a staff, a phrase a row, with Roman numerals under the bass,
 * letters over each phrase's first note and its cadence over the last; under it, a timeline of phrases, cadences
 * and the form, which follows playback. Click a phrase on the timeline to hear just that one. `quiz` hides the
 * letters, cadences and form until "Show the analysis".
 *
 * <PhraseDiagram keyName="G major" phrases="step-down/hc-plain step-down/pac-passing" />
 * <PhraseDiagram keyName="F major" phrases="long-short/pac-six-four long-short/pac-turn" elide />
 */
import { useMemo, useState } from 'react';
import { formatKey } from '../../../engine/key';
import { explainCadence, explainForm } from '../../../engine/phrase';
import { spanAt } from '../../../engine/timeline';
import { keyOf } from '../../../exercises/motives';
import {
  buildPiece,
  parseSpecs,
  PHRASE_BARS,
  pieceInfos,
  pieceLines,
  pieceSound,
  pieceTimeline,
  QUARTER_SECONDS,
} from '../../../exercises/phrases';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import styles from './Lesson.module.css';

export interface PhraseDiagramProps {
  keyName: string;
  /** "opening/ending …": phrase ids from `content/phrases.ts`. */
  phrases: string;
  /** Each phrase's last bar is the next one's first (book §13.7). */
  elide?: boolean;
  /** Hide the analysis until asked. */
  quiz?: boolean;
  caption?: string;
}

export function PhraseDiagram({
  keyName,
  phrases,
  elide = false,
  quiz = false,
  caption,
}: PhraseDiagramProps) {
  const [shown, setShown] = useState(!quiz);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const piece = useMemo(() => buildPiece(parseSpecs(phrases), k, { elide }), [phrases, k, elide]);
  const timeline = useMemo(() => pieceTimeline(piece, shown), [piece, shown]);
  const sound = useMemo(() => pieceSound(piece), [piece]);
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const playing = beat !== null;
  // The phrase sounding now is highlighted on the staff too (with elision, the later of two).
  const now = useMemo(() => {
    if (beat === null) return -1;
    let found = -1;
    piece.phrases.forEach((p, i) => {
      if (beat >= p.start && beat < p.start + p.beats) found = i;
    });
    return found;
  }, [beat, piece]);
  const lines = useMemo(
    () =>
      pieceLines(piece, {
        numerals: true,
        phraseLabels: shown ? 'letters' : 'numbers',
        cadences: shown,
        marked: now >= 0 ? [now] : [],
      }),
    [piece, shown, now],
  );
  const playPhrase = (i: number) => {
    const p = piece.phrases[i];
    if (!p) return;
    play(sound, {
      from: p.start * QUARTER_SECONDS,
      to: (p.start + p.beats) * QUARTER_SECONDS,
    });
  };
  const first = timeline.rows[0];
  const label = `${caption ?? `Phrases in ${formatKey(k)}`}${shown ? '' : ' (analysis hidden)'}`;
  return (
    <figure className={styles.example}>
      <div className={styles.staffWrap}>
        <Staff
          clef="treble"
          keySignature={k}
          columns={[]}
          lines={lines}
          barsPerSystem={PHRASE_BARS}
          label={label}
        />
      </div>
      <FormTimeline
        timeline={timeline}
        beat={beat}
        label="Phrases on a timeline"
        // Elided phrases are a row each: then the first row is only phrase 1.
        {...(first && first.spans.length === piece.phrases.length ? { onSelect: playPhrase } : {})}
        marked={first && beat !== null ? [spanAt(first, beat)] : []}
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
            ▶ Play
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
              Show the analysis
            </Button>
          </>
        )}
      </p>
      {shown && (
        <p className={styles.caption}>
          {piece.phrases.length === 1 && piece.phrases[0]
            ? explainCadence(piece.phrases[0].spans, piece.phrases[0].melody, k)
            : explainForm(pieceInfos(piece))}
        </p>
      )}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
