/**
 * Lesson widget, ch. 5 (PLAN §8: interval explorer, inversion visualizer). Pick a lower note and an
 * interval: the staff shows it melodically and harmonically, with its size counted in letter names and in
 * half steps, and it plays. With `invert`, it also shows the inversion (the lower note moved up an octave):
 * the numbers add to 9 and the quality flips (M ↔ m, A ↔ d, P stays P).
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  intervalLongName,
  intervalSemitones,
  invertInterval,
  formatInterval,
  parseInterval,
  transpose,
} from '../../../engine/interval';
import {
  formatPitch,
  formatPitchName,
  LETTERS,
  letterAt,
  letterIndex,
  pitchToMidi,
  type Pitch,
} from '../../../engine/pitch';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const DEFAULT_INTERVALS = 'P1|m2|M2|m3|M3|P4|A4|d5|P5|m6|M6|m7|M7|P8';
const STARTS: Pitch[] = LETTERS.flatMap((letter) =>
  [0, 1, -1].map((accidental) => ({ letter, accidental, octave: 4 })),
);

/** The letter names an interval spans, counting both ends: C up to E → C D E. */
function lettersSpanned(lower: Pitch, number: number): string {
  return Array.from({ length: number }, (_, i) => letterAt(letterIndex(lower.letter) + i)).join(
    ' ',
  );
}

export interface IntervalExplorerProps {
  intervals?: string;
  invert?: boolean;
  /** Starting lower note and interval, e.g. "C" and "M3". */
  from?: string;
  start?: string;
}

export function IntervalExplorer({
  intervals = DEFAULT_INTERVALS,
  invert = false,
  from = 'C',
  start = 'M3',
}: IntervalExplorerProps) {
  const { audio } = useServices();
  const id = useId();
  const options = intervals.split('|').map((t) => t.trim());
  const [lowerName, setLowerName] = useState(from);
  const [name, setName] = useState(options.includes(start) ? start : (options[0] ?? 'M3'));
  const lower: Pitch = STARTS.find((p) => formatPitchName(p) === lowerName) ?? {
    letter: 'C',
    accidental: 0,
    octave: 4,
  };
  const interval = parseInterval(name);
  const upper = transpose(lower, interval, 'up');
  const inverted = invertInterval(interval);
  // Inverting moves the lower note up an octave: it becomes the top note.
  const upperOctave = { ...lower, octave: lower.octave + 1 };
  const semis = intervalSemitones(interval);

  const play = (midis: number[][]) => {
    audio.playSteps(midis, 0.7);
  };

  return (
    <section className={styles.widget} aria-label="Interval explorer">
      <h3>Try it: build an interval</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-lower`}>From</label>
        <select
          id={`${id}-lower`}
          value={formatPitchName(lower)}
          onChange={(e) => {
            setLowerName(e.target.value);
          }}
        >
          {STARTS.map((p) => (
            <option key={formatPitchName(p)}>{formatPitchName(p)}</option>
          ))}
        </select>
        <label htmlFor={`${id}-interval`}>up a</label>
        <select
          id={`${id}-interval`}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {intervalLongName(parseInterval(o))} ({formatInterval(parseInterval(o))})
            </option>
          ))}
        </select>
        <Button
          onClick={() => {
            play([[pitchToMidi(lower)], [pitchToMidi(upper)]]);
          }}
        >
          ▶ One after the other
        </Button>
        <Button
          onClick={() => {
            play([[pitchToMidi(lower), pitchToMidi(upper)]]);
          }}
        >
          ▶ Together
        </Button>
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          clef="treble"
          columns={[[lower], [upper], [lower, upper]]}
          under={[formatPitch(lower), formatPitch(upper), formatInterval(interval)]}
          width={260}
          label={`${intervalLongName(interval)} from ${formatPitch(lower)} up to ${formatPitch(upper)}`}
        />
        {invert && (
          <LabelledStaff
            clef="treble"
            columns={[[upper], [upperOctave], [upper, upperOctave]]}
            under={[formatPitch(upper), formatPitch(upperOctave), formatInterval(inverted)]}
            width={260}
            label={`Inverted: ${intervalLongName(inverted)} from ${formatPitch(upper)} up to ${formatPitch(upperOctave)}`}
          />
        )}
      </div>
      <dl className={styles.facts} aria-live="polite">
        <dt>Interval</dt>
        <dd>
          {formatPitch(lower)} up to {formatPitch(upper)}: {intervalLongName(interval)} (
          {formatInterval(interval)})
        </dd>
        <dt>Size</dt>
        <dd>
          {interval.number} letter names ({lettersSpanned(lower, interval.number)})
        </dd>
        <dt>Half steps</dt>
        <dd>{semis}</dd>
        {invert && (
          <>
            <dt>Inverted</dt>
            <dd>
              {intervalLongName(inverted)} ({formatInterval(inverted)}): {interval.number} +{' '}
              {inverted.number} = 9, and {semis} + {intervalSemitones(inverted)} = 12 half steps
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}
