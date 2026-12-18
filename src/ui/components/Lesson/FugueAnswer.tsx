/**
 * Lesson example, ch. 30.8 (M7d): a fugue subject and its answer (`engine/fugue.ts`), the notes a tonal
 * answer changes marked, with the reason. Give a subject from `content/fugueThemes.ts`, or a short one
 * inline with its key (melody text, as in `parseMelody`). `real` adds the real answer underneath, to compare.
 * `quiz` shows the subject only, until "Show the answer" brings in the answer, the explanation and the
 * caption.
 *
 * <FugueAnswer subject="g-major" />
 * <FugueAnswer notes="r/8 C5/16 B4/16 C5/8 G4/8 A♭4/8" keyName="c minor" real caption="…" />
 * <FugueAnswer subject="e-minor" quiz caption="…" />
 */
import { useMemo, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { fugueAnswer, realAnswer } from '../../../engine/fugue';
import {
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  parseMelody,
} from '../../../engine/melody';
import type { CpMark } from '../../../engine/counterpoint';
import { formatKey, key, type KeyContext } from '../../../engine/key';
import { WHOLE } from '../../../engine/rhythm';
import { fugueSubject } from '../../../exercises/fugueThemes';
import { explain } from '../../../exercises/generators/fugue';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Lesson.module.css';

const QUARTER = 0.42;

export interface FugueAnswerProps {
  /** A subject id from content/fugueThemes.ts. */
  subject?: string;
  /** Or the subject's notes, with `keyName`. */
  notes?: string;
  /** "c minor", "G major". */
  keyName?: string;
  /** Show the real answer too (for a tonal subject: what the answer is not). */
  real?: boolean;
  /** Subject only, until the reader asks for the answer. */
  quiz?: boolean;
  caption?: string;
}

function keyOf(text: string): KeyContext {
  const [tonic = 'C', mode = 'major'] = text.split(' ');
  return key(tonic.charAt(0).toUpperCase() + tonic.slice(1), mode === 'minor' ? 'minor' : 'major');
}

export function FugueAnswer({
  subject: id,
  notes,
  keyName,
  real = false,
  quiz = false,
  caption,
}: FugueAnswerProps) {
  const { audio } = useServices();
  const stop = useRef<(() => void) | null>(null);
  const [shown, setShown] = useState(!quiz);
  const s = useMemo(() => {
    if (id) {
      const found = fugueSubject(id);
      if (!found) throw new Error(`Unknown fugue subject "${id}"`);
      return found;
    }
    if (!notes || !keyName) throw new Error('FugueAnswer needs a subject, or notes and keyName');
    const k = keyOf(keyName);
    return { id: 'inline', key: k, label: formatKey(k), notes: parseMelody(notes) };
  }, [id, notes, keyName]);
  const a = useMemo(() => fugueAnswer(s.notes, s.key), [s]);
  const marks: (CpMark | undefined)[] = [];
  for (const i of a.changed) marks[i] = 'expected';
  const subjectLine = melodyStaffLine('Subject', melodyClef(s.notes), s.notes);
  const lines = shown
    ? [
        subjectLine,
        melodyStaffLine(a.tonal ? 'Tonal answer' : 'Answer', melodyClef(a.notes), a.notes, marks),
        ...(real && a.tonal
          ? [melodyStaffLine('Real answer (not used)', melodyClef(a.notes), realAnswer(s.notes))]
          : []),
      ]
    : [subjectLine];
  const play = () => {
    stop.current?.();
    const gap = (melodyTicks(s.notes) / (WHOLE / 4)) * QUARTER + QUARTER;
    stop.current = audio.playTimed([
      ...melodySound(s.notes, QUARTER),
      ...(shown ? melodySound(a.notes, QUARTER, gap) : []),
    ]);
  };
  return (
    <figure className={styles.example}>
      <div className={styles.staffWrap}>
        <Staff
          clef="treble"
          keySignature={s.key}
          columns={[]}
          lines={lines}
          label={
            shown
              ? (caption ?? `A fugue subject in ${s.label} and its answer`)
              : `A fugue subject in ${s.label}`
          }
        />
      </div>
      {shown ? (
        <p>
          <Button onClick={play}>▶ Play</Button> The subject, then the answer. {explain(s, a)}
        </p>
      ) : (
        <p>
          <Button onClick={play}>▶ Play</Button> The subject.{' '}
          <Button
            onClick={() => {
              setShown(true);
            }}
          >
            Show the answer
          </Button>
        </p>
      )}
      {caption && shown && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
