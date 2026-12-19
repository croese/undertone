/**
 * Lesson widget, ch. 31.9 (M9b): the jazz scales on any tonic, with each note's number against the major scale.
 *
 * <JazzScales types="blues|bebopDominant|bebopMajor" tonic="C" />
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { SCALE_INFO } from '../../../engine/chordScale';
import { formatPitch, parsePitchName, type Pitch, pitchToMidi } from '../../../engine/pitch';
import { scale, SCALE_TYPES, type ScaleType } from '../../../engine/scale';
import { scaleFormula } from '../../../exercises/generators/chordScale';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const TONICS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function JazzScales({ types, tonic = 'C' }: { types: string; tonic?: string }) {
  const { audio } = useServices();
  const id = useId();
  const offered = types.split('|').flatMap((t) => SCALE_TYPES.find((s) => s === t.trim()) ?? []);
  const [type, setType] = useState<ScaleType>(offered[0] ?? 'major');
  const [root, setRoot] = useState(tonic);
  const notesFor = (t: ScaleType): Pitch[] => {
    const from: Pitch = { ...parsePitchName(root), octave: 4 };
    return [...scale(from, t), { ...from, octave: 5 }];
  };
  const notes = notesFor(type);
  const play = (p = notes) => {
    audio.playSteps(
      p.map((n) => [pitchToMidi(n)]),
      0.4,
    );
  };
  const info = SCALE_INFO[type];
  return (
    <section className={styles.widget} aria-label="Jazz scales">
      <h3>Try it: hear the scales</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-tonic`}>Tonic</label>
        <select
          id={`${id}-tonic`}
          value={root}
          onChange={(e) => {
            setRoot(e.target.value);
          }}
        >
          {TONICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <Button
          onClick={() => {
            play();
          }}
        >
          ▶ Up
        </Button>
        <Button
          onClick={() => {
            play([...notes].reverse());
          }}
        >
          ▶ Down
        </Button>
      </div>
      <div className={styles.controls} role="group" aria-label="Scale">
        {offered.map((t) => (
          <Button
            key={t}
            pressed={t === type}
            onClick={() => {
              setType(t);
              play(notesFor(t));
            }}
          >
            {SCALE_INFO[t].name}
          </Button>
        ))}
      </div>
      <div className={styles.tableWrap}>
        <LabelledStaff
          clef="treble"
          columns={notes.map((n) => [n])}
          under={[...scaleFormula(type).split(' '), '1']}
          width={80 + notes.length * 50}
          label={`${root} ${info.name}: ${notes.map(formatPitch).join(' ')}`}
        />
      </div>
      <p className={styles.caption} role="status">
        {root} {info.name}: {info.about}
        {info.also ? ` (also: ${info.also})` : ''}.
      </p>
    </section>
  );
}
