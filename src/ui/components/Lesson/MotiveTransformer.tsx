/**
 * Lesson widget, ch. 11 (M8a): pick a motive and an alteration; the motive and its altered version are drawn
 * on two staves and played one after the other, with a sentence on what changed. Inversion can be tonal (the
 * book's default) or real. The motives are Undertone's own (`content/motives.ts`), plus one given inline.
 *
 * <MotiveTransformer />
 * <MotiveTransformer notes="r/16 C4/16 D4/16 E4/16 F4/16 D4/16 E4/16 C4/16" keyName="C major" name="Bach, Invention No. 1" />
 */
import { useMemo, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatKey } from '../../../engine/key';
import {
  type MelodyNote,
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  parseMelody,
} from '../../../engine/melody';
import {
  ALTERATION_NAMES,
  ALTERATIONS,
  type Alteration,
  augment,
  changeInterval,
  changeRhythm,
  diminish,
  extend,
  invert,
  ornament,
  retrograde,
  transposeSteps,
} from '../../../engine/motive';
import { WHOLE } from '../../../engine/rhythm';
import { EXPLAIN } from '../../../exercises/generators/motive';
import { keyOf, type Motive, MOTIVES } from '../../../exercises/motives';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Lesson.module.css';

const QUARTER = 0.5;

export interface MotiveTransformerProps {
  /** An inline motive, shown first: melody text and its key. */
  notes?: string;
  keyName?: string;
  /** Its name on the button, e.g. "Bach, Invention No. 1". */
  name?: string;
  /** The alteration shown first. */
  alteration?: Alteration;
}

/** The first index at which `f` gives a version, or null. */
function firstWorking(notes: readonly MelodyNote[], f: (i: number) => MelodyNote[] | null) {
  for (let i = 0; i < notes.length; i++) {
    const v = f(i);
    if (v) return v;
  }
  return null;
}

/** The motive altered as asked: exact for the four exact ones, one typical change for the others. */
function altered(m: Motive, how: Alteration, real: boolean): MelodyNote[] | null {
  const k = m.key;
  try {
    switch (how) {
      case 'transposed':
        return transposeSteps(m.notes, k, 2);
      case 'inversion':
        return invert(m.notes, k, real);
      case 'retrograde':
        return retrograde(m.notes);
      case 'augmentation':
        return augment(m.notes);
      case 'diminution':
        return diminish(m.notes);
      case 'intervallic': {
        const sounding = m.notes.flatMap((n, i) => (n.pitch ? [i] : []));
        const i = sounding[Math.min(2, sounding.length - 1)] ?? 0;
        return changeInterval(m.notes, k, i, 1);
      }
      case 'rhythmic':
        return firstWorking(m.notes, (i) => changeRhythm(m.notes, i));
      case 'ornamentation':
        return firstWorking(m.notes, (i) => ornament(m.notes, k, i));
      case 'extension':
        return extend(m.notes, k, 2);
    }
  } catch {
    return null;
  }
}

export function MotiveTransformer({
  notes,
  keyName,
  name = 'Example',
  alteration = 'inversion',
}: MotiveTransformerProps) {
  const { audio } = useServices();
  const stop = useRef<(() => void) | null>(null);
  const inline = useMemo<Motive | null>(() => {
    if (!notes || !keyName) return null;
    const k = keyOf(keyName);
    return { id: 'inline', key: k, label: formatKey(k), notes: parseMelody(notes) };
  }, [notes, keyName]);
  const all = useMemo(() => [...(inline ? [inline] : []), ...MOTIVES], [inline]);
  const [id, setId] = useState(all[0]?.id ?? '');
  const [how, setHow] = useState<Alteration>(alteration);
  const [real, setReal] = useState(false);
  const m = all.find((x) => x.id === id) ?? all[0];
  if (!m) throw new Error('No motives');
  const v = altered(m, how, real);
  const usable = v && v.every((n) => n.duration.value !== '32');
  // One clef for both staves, so the two versions are easy to compare.
  const clef = melodyClef([...m.notes, ...(v && usable ? v : [])]);
  const lines = [
    melodyStaffLine('Motive', clef, m.notes),
    ...(v && usable ? [melodyStaffLine(ALTERATION_NAMES[how], clef, v)] : []),
  ];
  const play = () => {
    stop.current?.();
    const gap = (melodyTicks(m.notes) / (WHOLE / 4)) * QUARTER + 2 * QUARTER;
    stop.current = audio.playTimed([
      ...melodySound(m.notes, QUARTER),
      ...(v && usable ? melodySound(v, QUARTER, gap) : []),
    ]);
  };
  const labelOf = (x: Motive) => (x.id === 'inline' ? name : `Motive in ${x.label}`);
  return (
    <section className={styles.widget} aria-label="Motive transformer">
      <h3>Try it: alter a motive</h3>
      <div className={styles.controls} role="group" aria-label="Motive">
        {all.map((x) => (
          <Button
            key={x.id}
            pressed={x.id === m.id}
            onClick={() => {
              setId(x.id);
            }}
          >
            {labelOf(x)}
          </Button>
        ))}
      </div>
      <div className={styles.controls} role="group" aria-label="Alteration">
        {ALTERATIONS.map((a) => (
          <Button
            key={a}
            pressed={a === how}
            onClick={() => {
              setHow(a);
            }}
          >
            {ALTERATION_NAMES[a]}
          </Button>
        ))}
      </div>
      <div className={styles.controls}>
        <Button onClick={play}>▶ Play</Button>
        {how === 'inversion' && (
          <Button
            pressed={real}
            onClick={() => {
              setReal(!real);
            }}
          >
            Real inversion (exact intervals)
          </Button>
        )}
      </div>
      <div className={styles.staffWrap}>
        <Staff
          clef="treble"
          keySignature={m.key}
          columns={[]}
          lines={lines}
          label={`${labelOf(m)} and its ${ALTERATION_NAMES[how].toLowerCase()}`}
        />
      </div>
      <p aria-live="polite">
        {v && usable
          ? how === 'inversion'
            ? `${EXPLAIN.inversion} ${real ? 'A real inversion keeps every interval exactly, so notes outside the key can appear.' : 'A tonal inversion stays in the key, so a major 3rd up can come back as a minor 3rd down.'}`
            : EXPLAIN[how]
          : `This motive can’t be shown as ${ALTERATION_NAMES[how].toLowerCase()} here (its values are already as short as the staff draws).`}
      </p>
    </section>
  );
}
