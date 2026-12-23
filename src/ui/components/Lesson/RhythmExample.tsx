/**
 * A rhythm in a lesson (M5): notes with durations on a one-line staff (or on a clef with `notes`), a
 * time signature, labels under the notes (counts like "1 & 2 &"), and a play button that counts in a bar
 * with the metronome and plays it.
 *
 * <RhythmExample rhythm="q. 8 3[8 8 8] q" time="4/4" labels="1|2 &|3 trip let|4" caption="…" />
 * Rhythm syntax: engine/rhythm.ts `parseRhythm`. `beams="1-2 3-4"` beams those notes (0-based) instead
 * of beaming by the beat: for showing beaming mistakes. `time` can also be the sign "C" or "C|", or an uneven bar with its
 * groups, "5/8:3+2". `chords="G|||C"` makes it a lead sheet: a symbol over each note where the chord changes, played as
 * block chords under the tune.
 */
import { useMemo } from 'react';
import { useServices } from '../../../app/useServices';
import { parseChordSymbol, voiceChord } from '../../../engine/chord';
import { pitchToMidi } from '../../../engine/pitch';
import {
  durationName,
  eventsTicks,
  formatTimeSignature,
  parseRhythm,
  parseTimeSignature,
} from '../../../engine/rhythm';
import { Button } from '../Button';
import {
  type RhythmPlayback,
  rhythmPlayback,
  type TimedNote,
} from '../../../engine/rhythmPlayback';
import type { StaffClef, StaffRhythm } from '../Staff/types';
import { LabelledStaff } from './LabelledStaff';
import { parseColumns, parseLabels } from './notesText';
import styles from './Lesson.module.css';

export interface RhythmExampleProps {
  rhythm: string;
  time: string;
  /** Pitches, one column per note or rest (rests' pitches are ignored); none = a one-line staff. */
  notes?: string;
  clef?: StaffClef;
  labels?: string;
  /** Chord symbols, one per note ("|"-separated, empty where the chord stays). */
  chords?: string;
  caption?: string;
  /** Beats a minute (the meter's beat; in an uneven bar, the bottom number's note). */
  bpm?: number;
  beams?: string;
  /** Hide the play button (for rhythms written wrongly on purpose). */
  play?: boolean;
  /** The pickup's length, as a rhythm: "q" when the first quarter note comes before the first full bar. */
  pickup?: string;
  /** Notes to accent, as 0-based indices: "1 3". Drawn, and played louder than the rest. */
  accents?: string;
  /** Write "Swing" over the staff, and play the eighths long–short. */
  swing?: boolean;
}

function parseBeams(text: string | undefined): number[][] | undefined {
  if (!text) return undefined;
  return text.split(/\s+/).map((range) => {
    const [from = 0, to = from] = range.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}

/** Each symbol's chord, held until the next one, in the octave below middle C. */
function leadSheetChords(p: RhythmPlayback, symbols: readonly string[]): TimedNote[] {
  const changes = p.notes.flatMap((n, i) =>
    symbols[i] ? [{ at: n.start, symbol: symbols[i] }] : [],
  );
  return changes.map(({ at, symbol }, i) => ({
    midis: voiceChord(parseChordSymbol(symbol), 3).map(pitchToMidi),
    start: at,
    length: (changes[i + 1]?.at ?? p.seconds) - at,
    // Under the tune, not over it.
    velocity: 55,
  }));
}

export function RhythmExample({
  rhythm,
  time,
  notes,
  clef = 'treble',
  labels,
  chords,
  caption,
  bpm = 80,
  beams,
  play = true,
  pickup,
  accents,
  swing = false,
}: RhythmExampleProps) {
  const { audio } = useServices();
  const events = useMemo(() => parseRhythm(rhythm), [rhythm]);
  const ts = useMemo(() => parseTimeSignature(time), [time]);
  const columns = notes ? parseColumns(notes) : [];
  const symbols = parseLabels(chords);
  const pickupTicks = pickup ? eventsTicks(parseRhythm(pickup)) : 0;
  const accented = (accents ?? '').split(/\s+/).filter(Boolean);
  const markings = [...(swing ? ['tempo=Swing'] : []), ...accented.map((i) => `${i}:accent`)].join(
    ' ',
  );
  const staffRhythm = useMemo<StaffRhythm>(
    () => ({
      timeSignature: ts,
      rhythmOnly: !notes,
      beams: parseBeams(beams),
      ...(pickupTicks ? { pickup: pickupTicks } : {}),
      ...(markings ? { markings } : {}),
    }),
    [ts, notes, beams, pickupTicks, markings],
  );
  const spoken = `${formatTimeSignature(ts)}: ${events.map((e) => durationName(e.duration, e.rest)).join(', ')}`;

  const onPlay = () => {
    const pitches = columns.map((c) => c.map(pitchToMidi));
    const p = rhythmPlayback(events, ts, bpm, {
      pitches,
      pickup: pickupTicks,
      accents: accented.map(Number),
      swing,
    });
    audio.playTimed([...p.notes, ...leadSheetChords(p, symbols)], p.clicks);
  };

  return (
    <figure className={styles.example}>
      <LabelledStaff
        columns={columns}
        durations={events}
        rhythm={staffRhythm}
        clef={clef}
        under={parseLabels(labels)}
        over={symbols}
        label={caption ? `${caption} (${spoken})` : spoken}
        width={Math.max(220, 110 + events.length * 40)}
      />
      <figcaption className={styles.caption}>
        {play && (
          <Button onClick={onPlay} aria-label={`Play: ${caption ?? spoken}`}>
            ▶ Play
          </Button>
        )}{' '}
        {caption}
      </figcaption>
    </figure>
  );
}
