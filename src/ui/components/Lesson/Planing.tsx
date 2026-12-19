/**
 * Lesson widget, ch. 32.1 (M9b): planing. One melody, one chord shape under every note, moved exactly (one chord type
 * throughout) or within the key (the types change), with each chord named.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { identifyChord } from '../../../engine/chord';
import { identifyJazz } from '../../../engine/jazz';
import { formatKey, type KeyContext } from '../../../engine/key';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  pitchToMidi,
  staffStep,
} from '../../../engine/pitch';
import { keyNoteAt, planeExactly, planeInKey } from '../../../engine/sonority';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

/** Steps of the scale under the melody note, lowest first. */
const SHAPES = {
  triad: { name: 'Triads', steps: [0, 2, 4] },
  seventh: { name: 'Seventh chords', steps: [0, 2, 4, 6] },
  ninth: { name: 'Ninth chords', steps: [0, 2, 4, 6, 8] },
} as const;
type Shape = keyof typeof SHAPES;
const SHAPE_IDS = Object.keys(SHAPES) as Shape[];
/** The melody, in scale steps from the tonic: up and back down past where it started. */
const MELODY = [1, 2, 3, 2, 1, 0, 1];

/** The first chord is built on the key's 5th degree, so a 7th or 9th chord starts as a dominant. */
function planed(k: KeyContext, shape: Shape, exact: boolean): Pitch[][] {
  const { steps } = SHAPES[shape];
  const tonic = staffStep({ ...k.tonic, octave: 4 });
  const top = tonic + 4 + (steps.at(-1) ?? 0) - 7;
  const line = MELODY.map((s) => keyNoteAt(k, top + s - 1));
  const first = steps.map((s) => keyNoteAt(k, tonic - 3 + s));
  return exact ? planeExactly(first, line) : planeInKey(first, line, k);
}

/** "G9", from the chord's notes: they're stacked on their root. */
function stackName(notes: readonly Pitch[]): string {
  const [root] = notes;
  if (!root) return '';
  const symbol =
    notes.length < 5
      ? identifyChord(notes).find((c) => c.inversion === 0)?.symbol
      : identifyJazz(notes.map(pitchToMidi)).find((r) => r.rootInBass)?.chord.suffix;
  if (symbol === undefined) return formatPitchName(root);
  return notes.length < 5 ? symbol : formatPitchName(root) + symbol;
}

export function Planing({
  shape = 'ninth',
  keySig = 'C-major',
}: {
  shape?: Shape;
  keySig?: string;
}) {
  const { audio } = useServices();
  const id = useId();
  const [chosen, setChosen] = useState<Shape>(shape);
  const [exact, setExact] = useState(true);
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const chords = planed(key, chosen, exact);
  const play = (list: Pitch[][]) => {
    audio.playSteps(
      list.map((c) => c.map(pitchToMidi)),
      0.7,
    );
  };
  return (
    <section className={styles.widget} aria-label="Planing">
      <h3>Try it: one shape, sliding</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-shape`}>Chords</label>
        <select
          id={`${id}-shape`}
          value={chosen}
          onChange={(e) => {
            const next = SHAPE_IDS.find((s) => s === e.target.value);
            if (next) setChosen(next);
          }}
        >
          {SHAPE_IDS.map((s) => (
            <option key={s} value={s}>
              {SHAPES[s].name}
            </option>
          ))}
        </select>
        <KeyPicker value={key} onChange={setKey} modes={['major']} />
        <Button
          onClick={() => {
            play(chords);
          }}
        >
          ▶ Play
        </Button>
      </div>
      <div className={styles.controls} role="group" aria-label="How it moves">
        {[true, false].map((e) => (
          <Button
            key={String(e)}
            pressed={e === exact}
            onClick={() => {
              setExact(e);
              play(planed(key, chosen, e));
            }}
          >
            {e ? 'Exactly: one chord type' : 'Within the key'}
          </Button>
        ))}
      </div>
      <div className={styles.tableWrap}>
        <LabelledStaff
          clef="grand"
          columns={chords}
          under={chords.map(stackName)}
          width={90 + chords.length * 78}
          label={chords.map((c) => `${stackName(c)}: ${c.map(formatPitch).join(' ')}`).join('; ')}
        />
      </div>
      <p className={styles.caption}>
        {exact
          ? `Every voice moves by the same interval, so the chords leave ${formatKey(key)}.`
          : `Every note stays in ${formatKey(key)}, so the chord types change.`}
      </p>
    </section>
  );
}
