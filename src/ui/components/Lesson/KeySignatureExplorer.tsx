/**
 * Lesson widget, ch. 2–3 (PLAN §8: circle of fifths). Click a key on the circle: its signature appears on
 * the staff, and the facts below list its sharps or flats in order, its relative key and its parallel key.
 */
import { useState } from 'react';
import {
  formatKey,
  key,
  keySignature,
  type Mode,
  parallelKey,
  relativeKey,
} from '../../../engine/key';
import { formatPitchName } from '../../../engine/pitch';
import { CircleOfFifths } from '../CircleOfFifths/CircleOfFifths';
import styles from './Lesson.module.css';

export function KeySignatureExplorer({
  start = 'C',
  mode = 'major',
}: {
  start?: string;
  mode?: Mode;
}) {
  const [value, setValue] = useState(() => key(start, mode));
  const sig = keySignature(value);
  const kind = sig.count > 0 ? 'Sharps' : 'Flats';
  return (
    <section className={styles.widget} aria-label="Key signature explorer">
      <h3>Try it: click a key</h3>
      <CircleOfFifths value={value} onSelect={setValue} />
      <dl className={styles.facts} aria-live="polite">
        <dt>Key</dt>
        <dd>{formatKey(value)}</dd>
        <dt>{sig.count === 0 ? 'Signature' : kind}</dt>
        <dd>
          {sig.count === 0
            ? 'none'
            : `${sig.accidentals.map(formatPitchName).join(' ')} (${String(Math.abs(sig.count))})`}
        </dd>
        <dt>Relative {value.mode === 'major' ? 'minor' : 'major'}</dt>
        <dd>{formatKey(relativeKey(value))} (same signature)</dd>
        <dt>Parallel {value.mode === 'major' ? 'minor' : 'major'}</dt>
        <dd>{formatKey(parallelKey(value))} (same tonic)</dd>
      </dl>
    </section>
  );
}
