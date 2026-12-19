/**
 * Lesson widget, ch. 32.3 (M9b): build a chord in 3rds, 4ths, 5ths or 2nds from a key's notes, and see it named by the
 * intervals between its neighbours (`readStack`). This widget names these chords; the Live Namer doesn't.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { keyCollection, type KeyContext } from '../../../engine/key';
import { formatPitch, formatPitchName, type Pitch, pitchToMidi } from '../../../engine/pitch';
import {
  buildStack,
  neighbourIntervals,
  readStack,
  STACK_KINDS,
  STACKS,
  type StackKind,
} from '../../../engine/sonority';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const COUNTS = [3, 4, 5, 6];

export function StackBuilder({
  stack = 'quartal',
  keySig = 'C-major',
}: {
  stack?: StackKind;
  keySig?: string;
}) {
  const { audio } = useServices();
  const id = useId();
  const [kind, setKind] = useState<StackKind>(stack);
  const [count, setCount] = useState(4);
  const [key, setKey] = useState<KeyContext>(() => keyFromProp(keySig));
  const [degree, setDegree] = useState(1);
  const letters = keyCollection(key);
  const start = letters[degree] ?? key.tonic;
  const notesFor = (k: StackKind): Pitch[] =>
    buildStack(key, { ...start, octave: k === 'quintal' ? 2 : k === 'secundal' ? 4 : 3 }, k, count);
  const notes = notesFor(kind);
  const read = readStack(notes);
  const play = (n = notes) => {
    const midis = n.map(pitchToMidi);
    audio.playSteps([midis, ...midis.map((m) => [m]), midis], [1, ...midis.map(() => 0.35), 1.5]);
  };
  return (
    <section className={styles.widget} aria-label="Stacked chords">
      <h3>Try it: stack a chord</h3>
      <div className={styles.controls} role="group" aria-label="Stacked in">
        {STACK_KINDS.map((k) => (
          <Button
            key={k}
            pressed={k === kind}
            onClick={() => {
              setKind(k);
              play(notesFor(k));
            }}
          >
            {STACKS[k].of}
          </Button>
        ))}
      </div>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} modes={['major']} />
        <label htmlFor={`${id}-from`}>Lowest note</label>
        <select
          id={`${id}-from`}
          value={degree}
          onChange={(e) => {
            setDegree(Number(e.target.value));
          }}
        >
          {letters.map((n, i) => (
            <option key={formatPitchName(n)} value={i}>
              {formatPitchName(n)}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-count`}>Notes</label>
        <select
          id={`${id}-count`}
          value={count}
          onChange={(e) => {
            setCount(Number(e.target.value));
          }}
        >
          {COUNTS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Button
          onClick={() => {
            play();
          }}
        >
          ▶ Play
        </Button>
      </div>
      <LabelledStaff
        clef="grand"
        columns={[notes]}
        width={220}
        label={`${read ? STACKS[read.kind].name : ''} chord: ${notes.map(formatPitch).join(' ')}`}
      />
      <p className={styles.caption} role="status">
        {read ? `${STACKS[read.kind].name}: ` : ''}
        {notes.map(formatPitchName).join(' ')}, with {neighbourIntervals(notes).join(', ')} between
        neighbours.
      </p>
    </section>
  );
}
