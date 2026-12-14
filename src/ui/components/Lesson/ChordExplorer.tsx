/**
 * Lesson widget, ch. 6 and 8 (PLAN §8: triads, seventh-chord explorer). Pick a root, a quality and an
 * inversion; the chord appears on the staff with each note's chord member under it (root, 3rd, 5th, 7th),
 * and the facts list its lead-sheet symbol, its stack of thirds and, for triads and sevenths, its
 * figured-bass inversion symbol. Plays together or one note at a time.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  type ChordQuality,
  chordQualityName,
  chordSymbol,
  figuredBassFor,
  inversionName,
  isLeadSheetOnly,
  makeChord,
  MEMBER_NAMES,
  voiceChord,
} from '../../../engine/chord';
import { formatInterval, intervalBetween } from '../../../engine/interval';
import {
  formatPitch,
  formatPitchName,
  LETTERS,
  pitchToMidi,
  type Pitch,
  type PitchName,
} from '../../../engine/pitch';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const ROOTS: PitchName[] = LETTERS.flatMap((letter) =>
  [0, 1, -1].map((accidental) => ({ letter, accidental })),
);

const KNOWN: readonly ChordQuality[] = [
  'maj',
  'min',
  'dim',
  'aug',
  'sus2',
  'sus4',
  'maj7',
  'dom7',
  'min7',
  'hdim7',
  'dim7',
];

function isQuality(q: string): q is ChordQuality {
  return (KNOWN as readonly string[]).includes(q);
}

/** What sits in each member slot: for sus chords the "3rd" is a 2nd or 4th. */
function memberName(quality: ChordQuality, index: number): string {
  if (index === 1 && quality === 'sus2') return '2nd';
  if (index === 1 && quality === 'sus4') return '4th';
  return MEMBER_NAMES[index] ?? '';
}

export interface ChordExplorerProps {
  /** Qualities offered, "|"-separated: maj, min, dim, aug, sus2, sus4, maj7, dom7, min7, hdim7, dim7. */
  qualities?: string;
  /** Offer inversions. */
  inversions?: boolean;
  /** Starting root and quality, e.g. "D" and "min". */
  root?: string;
  start?: string;
}

export function ChordExplorer({
  qualities = 'maj|min|dim|aug',
  inversions = false,
  root = 'C',
  start,
}: ChordExplorerProps) {
  const { audio } = useServices();
  const id = useId();
  const offered = qualities
    .split('|')
    .map((q) => q.trim())
    .filter(isQuality);
  const [rootName, setRootName] = useState(root);
  const [quality, setQuality] = useState<ChordQuality>(
    start && isQuality(start) && offered.includes(start) ? start : (offered[0] ?? 'maj'),
  );
  const [inversion, setInversion] = useState(0);
  const rootPitch = ROOTS.find((p) => formatPitchName(p) === rootName) ?? ROOTS[0];
  const chord = makeChord(rootPitch ?? { letter: 'C', accidental: 0 }, quality, 0);
  const size = chord.tones.length;
  const inv = isLeadSheetOnly(quality) ? 0 : Math.min(inversion, size - 1);
  const shown = inv === 0 ? chord : makeChord(chord.root, quality, inv);
  // Keep the chord on the treble staff: from the 4th octave, down one if the top note would pass A5.
  const high = voiceChord(shown, 4);
  const voiced: Pitch[] = Math.max(...high.map(pitchToMidi)) > 81 ? voiceChord(shown, 3) : high;
  const order = [...Array(size).keys()].map((i) => (i + inv) % size);
  const members = order.map((i) => memberName(quality, i));
  // Measured on the root-position voicing, so every interval is counted upwards from the lower note.
  const stack = voiceChord(chord, 4);
  const thirds = stack.slice(1).map((p, i) => formatInterval(intervalBetween(stack[i] ?? p, p)));
  const fromRoot = stack.slice(1).map((p) => formatInterval(intervalBetween(stack[0] ?? p, p)));
  const figures = figuredBassFor(quality, inv);
  const symbol = chordSymbol(chord.root, quality, shown.bass);
  const midis = voiced.map(pitchToMidi);

  return (
    <section className={styles.widget} aria-label="Chord explorer">
      <h3>Try it: build a chord</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-root`}>Root</label>
        <select
          id={`${id}-root`}
          value={formatPitchName(chord.root)}
          onChange={(e) => {
            setRootName(e.target.value);
          }}
        >
          {ROOTS.map((p) => (
            <option key={formatPitchName(p)}>{formatPitchName(p)}</option>
          ))}
        </select>
        {offered.length > 1 && (
          <>
            <label htmlFor={`${id}-quality`}>Quality</label>
            <select
              id={`${id}-quality`}
              value={quality}
              onChange={(e) => {
                if (isQuality(e.target.value)) setQuality(e.target.value);
              }}
            >
              {offered.map((q) => (
                <option key={q} value={q}>
                  {chordQualityName(q)}
                </option>
              ))}
            </select>
          </>
        )}
        <Button
          onClick={() => {
            audio.playSteps([midis], 1.2);
          }}
        >
          ▶ Together
        </Button>
        <Button
          onClick={() => {
            audio.playSteps(
              midis.map((m) => [m]),
              0.45,
            );
          }}
        >
          ▶ One by one
        </Button>
      </div>
      {inversions && !isLeadSheetOnly(quality) && (
        <div className={styles.controls} role="group" aria-label="Inversion">
          {[...Array(size).keys()].map((i) => (
            <Button
              key={i}
              pressed={inv === i}
              onClick={() => {
                setInversion(i);
              }}
            >
              {i === 0 ? 'Root position' : `${['', '1st', '2nd', '3rd'][i] ?? ''} inversion`}
            </Button>
          ))}
        </div>
      )}
      <LabelledStaff
        clef="treble"
        columns={[voiced]}
        under={[members.join(' · ')]}
        width={200}
        label={`${symbol}: ${voiced.map(formatPitch).join(', ')}`}
      />
      <dl className={styles.facts} aria-live="polite">
        <dt>Chord</dt>
        <dd>
          {formatPitchName(chord.root)} {chordQualityName(quality)}
          {isLeadSheetOnly(quality) ? '' : `, ${inversionName(shown)}`}
        </dd>
        <dt>Symbol</dt>
        <dd>{symbol}</dd>
        <dt>Notes</dt>
        <dd>
          {chord.tones
            .map((t, i) => `${formatPitchName(t)} (${memberName(quality, i)})`)
            .join(', ')}
        </dd>
        <dt>Built from</dt>
        <dd>
          {isLeadSheetOnly(quality)
            ? `the root, then ${fromRoot.join(' and ')} above it`
            : `stacked 3rds: ${thirds.join(' + ')}; from the root ${fromRoot.join(', ')}`}
        </dd>
        {inversions && !isLeadSheetOnly(quality) && (
          <>
            <dt>Figures</dt>
            <dd>{figures === '' ? 'none (root-position triad)' : figures}</dd>
          </>
        )}
      </dl>
    </section>
  );
}
