/**
 * Lesson widget, ch. 7–8 (PLAN §8: diatonic chord ladder): the Sandbox's chord ladder with a key picker, so
 * a lesson can compare keys (C major with A minor, or a flat key). Triads or seventh chords.
 */
import { useState } from 'react';
import type { KeyContext } from '../../../engine/key';
import { ChordLadder } from '../ChordLadder/ChordLadder';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import styles from './Lesson.module.css';

export interface DiatonicChordsProps {
  /** Starting key, e.g. "C-major" or "A-minor". */
  keySig?: string;
  /** Keys offered: "major", "minor" or both ("major|minor", the default). */
  modes?: string;
}

export function DiatonicChords({ keySig, modes = 'major|minor' }: DiatonicChordsProps) {
  const offered = modes
    .split('|')
    .map((m) => m.trim())
    .filter((m): m is KeyContext['mode'] => m === 'major' || m === 'minor');
  const [key, setKey] = useState(() => keyFromProp(keySig));
  return (
    <section className={styles.widget} aria-label="Diatonic chords">
      <h3>Try it: the chords of a key</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} modes={offered.length > 0 ? offered : undefined} />
      </div>
      <ChordLadder keyContext={key} />
    </section>
  );
}
