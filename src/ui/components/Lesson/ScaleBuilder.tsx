/**
 * Lesson widget, ch. 2–3 (PLAN §8: scale builder, minor-form toggler). Pick a tonic and a scale type; the
 * scale appears on the staff with its whole and half steps marked between the notes and scale degrees (or
 * their names) under them, and plays. Major, and the three minor forms.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { allKeys, key, keyId, type Mode } from '../../../engine/key';
import { formatPitch, formatPitchName, pitchToMidi, type Pitch } from '../../../engine/pitch';
import { degreeName, scale, stepLabels, type ScaleType } from '../../../engine/scale';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const TYPES: Record<string, { name: string; mode: Mode }> = {
  major: { name: 'Major', mode: 'major' },
  naturalMinor: { name: 'Natural minor', mode: 'minor' },
  harmonicMinor: { name: 'Harmonic minor', mode: 'minor' },
  melodicMinor: { name: 'Melodic minor', mode: 'minor' },
};

const CARETS = ['1̂', '2̂', '3̂', '4̂', '5̂', '6̂', '7̂', '1̂'];

export interface ScaleBuilderProps {
  /** Scale types offered, "|"-separated (major, naturalMinor, harmonicMinor, melodicMinor). */
  types?: string;
  /** Show degree names (tonic, supertonic…) instead of numbers. */
  names?: boolean;
  /** Starting tonic, e.g. "D" or "B♭". */
  tonic?: string;
}

export function ScaleBuilder({ types = 'major', names = false, tonic = 'C' }: ScaleBuilderProps) {
  const { audio } = useServices();
  const id = useId();
  const offered = types
    .split('|')
    .map((t) => t.trim())
    .filter((t) => t in TYPES) as ScaleType[];
  const [type, setType] = useState<ScaleType>(offered[0] ?? 'major');
  const mode = TYPES[type]?.mode ?? 'major';
  const tonics = allKeys(mode).map((k) => formatPitchName(k.tonic));
  const [tonicName, setTonicName] = useState(tonic);
  // Switching major ↔ minor keeps the tonic if it's a usual key in the new mode (no D♯ major), else C or A.
  const current = tonics.includes(tonicName) ? tonicName : mode === 'minor' ? 'A' : 'C';
  const tonicKey = key(current, mode);
  const tonicPitch: Pitch = { ...tonicKey.tonic, octave: 4 };
  const notes = scale(tonicPitch, type);
  const top: Pitch = { ...tonicPitch, octave: tonicPitch.octave + 1 };
  const columns = [...notes, top].map((p) => [p]);
  const raisedSeventh = type !== 'naturalMinor';
  // The names are wider than the notes' spacing, so every other one goes on a second row.
  const under = names
    ? [...notes.map((_, i) => degreeName(i + 1, mode === 'minor' && !raisedSeventh)), 'tonic'].map(
        (name, i) => (i % 2 === 0 ? name : `\n${name}`),
      )
    : CARETS;
  const typeName = TYPES[type]?.name ?? type;

  return (
    <section className={styles.widget} aria-label="Scale builder">
      <h3>Try it: build a scale</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-tonic`}>Tonic</label>
        <select
          id={`${id}-tonic`}
          value={current}
          onChange={(e) => {
            setTonicName(e.target.value);
          }}
        >
          {tonics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {offered.length > 1 && (
          <span role="group" aria-label="Scale type" className={styles.controls}>
            {offered.map((t) => (
              <Button
                key={t}
                pressed={type === t}
                onClick={() => {
                  setType(t);
                }}
              >
                {TYPES[t]?.name}
              </Button>
            ))}
          </span>
        )}
        <Button
          onClick={() => {
            audio.playSteps(
              columns.map((c) => c.map(pitchToMidi)),
              0.45,
            );
          }}
        >
          ▶ Play
        </Button>
      </div>
      <LabelledStaff
        key={keyId(tonicKey)}
        clef="treble"
        columns={columns}
        under={under}
        // No room between names; the steps are in the caption below.
        between={names ? [] : stepLabels(notes)}
        width={names ? 560 : 440}
        label={`${current} ${typeName.toLowerCase()} scale: ${[...notes, top].map(formatPitch).join(', ')}`}
      />
      <p className={styles.caption} role="status">
        {current} {typeName.toLowerCase()}: {stepLabels(notes).join(' ')}
        {type === 'melodicMinor' && ' (going up; coming down it usually uses the natural minor)'}
      </p>
    </section>
  );
}
