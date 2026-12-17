/**
 * Lesson widget, ch. 30 (M7c): species counterpoint against one of the cantus firmi in
 * `content/cantusFirmi.ts`, checked live by the rules of book ch. 30. `notes` starts it with a counterpoint
 * (one note per slot of the species' rhythm) to study or fix; `below` writes it under the c.f.
 *
 * <Counterpoint cf="fux-d" species={2} notes="D5 C5 A4 …" caption="Second species above Fux's D dorian." />
 *
 * Fifth species (florid) has no fixed rhythm, so it's shown, not checked: give each note its value after a
 * slash (w, h or q; "~" after it ties it to the next), as in `notes="D5/h A4/h B4/q C5/q~ C5/h …"`.
 */
import { useMemo, useRef } from 'react';
import { useServices } from '../../../app/useServices';
import { cantusFirmus } from '../../../exercises/cantusFirmi';
import {
  cpClefs,
  type CpExercise,
  modeKey,
  modeLabel,
  type Species,
} from '../../../engine/counterpoint';
import { parsePitch, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import { CounterpointChecker } from '../Counterpoint/CounterpointChecker';
import { LINE_BEATS } from '../Staff/lines';
import { Staff } from '../Staff/Staff';
import type { LineNote, StaffLine } from '../Staff/types';
import styles from './Lesson.module.css';

export interface CounterpointProps {
  /** A c.f. id: fux-d, fux-e … or an original, c-major … */
  cf: string;
  species?: Species | 5;
  /** The counterpoint below the c.f. */
  below?: boolean;
  notes?: string;
  /** The `notes` break a rule on purpose (a counterpoint to fix): the lesson test expects an error in them. */
  fix?: boolean;
  caption?: string;
}

const QUARTER_SECONDS = 0.45;

/** "D5/h" → a half-note D5; "C5/q~" a quarter tied to the next note. */
function parseFlorid(text: string): LineNote[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const [pitch = '', value = 'w'] = token.split('/');
      const tie = value.endsWith('~');
      const duration = value.replace('~', '') as LineNote['duration'];
      if (!(duration in LINE_BEATS)) throw new Error(`Bad note value in "${token}"`);
      return { pitch: parsePitch(pitch), duration, ...(tie ? { tie } : {}) };
    });
}

function FloridExample({
  exercise,
  notes,
  caption,
}: {
  exercise: CpExercise;
  notes: string;
  caption?: string;
}) {
  const { audio } = useServices();
  const stop = useRef<(() => void) | null>(null);
  const line = useMemo(() => parseFlorid(notes), [notes]);
  const clefs = cpClefs(exercise);
  const lines: StaffLine[] = useMemo(() => {
    const cf: StaffLine = {
      clef: clefs.cf,
      name: 'Cantus firmus',
      notes: exercise.cf.map((pitch) => ({ pitch, duration: 'w' })),
    };
    const cp: StaffLine = { clef: clefs.cp, name: 'Counterpoint', notes: line };
    return exercise.cfAbove ? [cf, cp] : [cp, cf];
  }, [exercise, line, clefs.cf, clefs.cp]);
  const play = () => {
    stop.current?.();
    const timed = exercise.cf.map((p, bar) => ({
      midis: [pitchToMidi(p)],
      start: bar * 4 * QUARTER_SECONDS,
      length: 4 * QUARTER_SECONDS,
    }));
    let beat = 0;
    let held = 0;
    line.forEach((n, i) => {
      const beats = LINE_BEATS[n.duration];
      // A note tied over is held by the note before it, not struck again.
      if (n.pitch && held === 0) {
        let length = beats;
        for (let k = i; line[k]?.tie && line[k + 1]; k++)
          length += LINE_BEATS[line[k + 1]?.duration ?? 'q'];
        timed.push({
          midis: [pitchToMidi(n.pitch)],
          start: beat * QUARTER_SECONDS,
          length: length * QUARTER_SECONDS,
        });
      }
      held = n.tie ? 1 : 0;
      beat += beats;
    });
    stop.current = audio.playTimed(timed);
  };
  return (
    <figure className={styles.example}>
      <Staff
        clef="treble"
        keySignature={modeKey(exercise.mode)}
        columns={[]}
        lines={lines}
        label={caption ?? 'Florid counterpoint'}
      />
      <p>
        <Button onClick={play}>Play</Button> {modeLabel(exercise.mode)}, fifth species.
      </p>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}

export function Counterpoint({
  cf: id,
  species = 1,
  below = false,
  notes,
  caption,
}: CounterpointProps) {
  const cf = cantusFirmus(id);
  if (!cf) throw new Error(`Unknown cantus firmus "${id}"`);
  const exercise: CpExercise = {
    cf: cf.notes,
    mode: cf.mode,
    species: species === 5 ? 1 : species,
    cfAbove: below,
  };
  if (species === 5)
    return (
      <FloridExample exercise={exercise} notes={notes ?? ''} {...(caption ? { caption } : {})} />
    );
  const initial = notes
    ? notes
        .trim()
        .split(/\s+/)
        .map((t) => (t === '-' ? null : parsePitch(t)))
    : undefined;
  return (
    <figure className={styles.example}>
      <CounterpointChecker
        cantusFirmus={id}
        species={species}
        cfAbove={below}
        {...(initial ? { initial } : {})}
        label={caption ?? 'Counterpoint'}
      />
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
