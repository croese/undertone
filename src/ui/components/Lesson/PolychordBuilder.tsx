/**
 * Lesson widget, ch. 32.4 (M9b): put one chord over another, written as the book does, one symbol above a line and
 * the other below (a slash would mean a bass note).
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { type ChordQuality, makeChord } from '../../../engine/chord';
import { formatPitch, formatPitchName, parsePitchName, pitchToMidi } from '../../../engine/pitch';
import { makePolychord, polychordName } from '../../../engine/sonority';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const ROOTS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const QUALITIES: { id: ChordQuality; name: string }[] = [
  { id: 'maj', name: 'major' },
  { id: 'min', name: 'minor' },
  { id: 'dom7', name: 'dominant 7th' },
];
interface Part {
  root: string;
  quality: ChordQuality;
}
const symbolOf = (p: Part) => makeChord(parsePitchName(p.root), p.quality).symbol;

function PartPicker({
  name,
  part,
  onChange,
}: {
  name: string;
  part: Part;
  onChange: (p: Part) => void;
}) {
  const id = useId();
  return (
    <div className={styles.controls} role="group" aria-label={`${name} chord`}>
      <label htmlFor={`${id}-root`}>{name} chord</label>
      <select
        id={`${id}-root`}
        value={part.root}
        onChange={(e) => {
          onChange({ ...part, root: e.target.value });
        }}
      >
        {ROOTS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <select
        aria-label={`${name} chord type`}
        value={part.quality}
        onChange={(e) => {
          const next = QUALITIES.find((q) => q.id === e.target.value);
          if (next) onChange({ ...part, quality: next.id });
        }}
      >
        {QUALITIES.map((q) => (
          <option key={q.id} value={q.id}>
            {q.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PolychordBuilder({ upper = 'D', lower = 'C' }: { upper?: string; lower?: string }) {
  const { audio } = useServices();
  const [top, setTop] = useState<Part>({ root: upper, quality: 'maj' });
  const [bottom, setBottom] = useState<Part>({ root: lower, quality: 'maj' });
  const p = makePolychord(symbolOf(top), symbolOf(bottom));
  const all = [...p.lowerNotes, ...p.upperNotes];
  const play = (notes: typeof all) => {
    audio.playChord(notes.map(pitchToMidi), 1.6);
  };
  return (
    <section className={styles.widget} aria-label="Polychords">
      <h3>Try it: one chord over another</h3>
      <PartPicker name="Upper" part={top} onChange={setTop} />
      <PartPicker name="Lower" part={bottom} onChange={setBottom} />
      <div className={styles.controls}>
        <Button
          onClick={() => {
            play(p.upperNotes);
          }}
        >
          ▶ Upper
        </Button>
        <Button
          onClick={() => {
            play(p.lowerNotes);
          }}
        >
          ▶ Lower
        </Button>
        <Button
          onClick={() => {
            play(all);
          }}
        >
          ▶ Both
        </Button>
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          clef="grand"
          columns={[all]}
          width={220}
          label={`${polychordName(p)}: ${all.map(formatPitch).join(' ')}`}
        />
        <div>
          <span className={styles.polychord} aria-hidden="true">
            <span>{p.upper.symbol}</span>
            <span>{p.lower.symbol}</span>
          </span>
          <p className={styles.caption} role="status">
            {polychordName(p)}: {p.upper.tones.map(formatPitchName).join(' ')} above{' '}
            {p.lower.tones.map(formatPitchName).join(' ')}.
          </p>
        </div>
      </div>
    </section>
  );
}
