/**
 * Lesson example, ch. 10–11 (M8a): a melody, optionally over chords (Roman numerals under a bass line), with
 * labels over its notes. With `nct` the labels are the non-chord tones `engine/nct.ts` finds, each explained
 * under the staff; `labels` gives them by hand instead (motives and subphrases: "a", "a′"). `quiz` hides the
 * labels and explanations until "Show the analysis".
 *
 * <MelodyExample keyName="C major" melody="E5/q D5/q C5/h" harmony="I/w" nct />
 * <MelodyExample keyName="G major" melody="…" labels={{ 0: 'a', 6: 'a′' }} caption="…" />
 */
import { useMemo, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import type { CpMark } from '../../../engine/counterpoint';
import { formatKey } from '../../../engine/key';
import { melodyClef, melodySound, melodyStaffLine, parseMelody } from '../../../engine/melody';
import {
  describeReading,
  harmonyBass,
  harmonySound,
  NCT_LABELS,
  onsets,
  parseHarmony,
  prettyNumeral,
  readMelody,
} from '../../../engine/nct';
import { keyOf } from '../../../exercises/motives';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Lesson.module.css';

const QUARTER = 0.55;

export interface MelodyExampleProps {
  /** Melody text, as in `parseMelody`: "C5/8 D5/8 E5/q". */
  melody: string;
  /** "C major", "a minor". */
  keyName: string;
  /** Chords with lengths: "I/h V/h". Drawn as numerals under a bass line, and played. */
  harmony?: string;
  /** The bass line; by default each chord's bass note. */
  bass?: string;
  /** Label the non-chord tones (needs `harmony`). */
  nct?: boolean;
  /** Labels by note index, written over the melody. */
  labels?: Record<number, string>;
  /** Notes to highlight, by index. */
  marks?: number[];
  /** Hide the labels until asked. */
  quiz?: boolean;
  name?: string;
  caption?: string;
}

export function MelodyExample({
  melody: melodyText,
  keyName,
  harmony,
  bass: bassText,
  nct = false,
  labels = {},
  marks = [],
  quiz = false,
  name = 'Melody',
  caption,
}: MelodyExampleProps) {
  const { audio } = useServices();
  const stop = useRef<(() => void) | null>(null);
  const [shown, setShown] = useState(!quiz);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const melody = useMemo(() => parseMelody(melodyText), [melodyText]);
  const spans = useMemo(() => (harmony ? parseHarmony(harmony, k) : []), [harmony, k]);
  const bass = useMemo(
    () =>
      bassText
        ? parseMelody(bassText)
        : spans.length > 0
          ? harmonyBass(spans, { melody, key: k })
          : [],
    [bassText, spans, melody, k],
  );
  const readings = useMemo(
    () => (nct && spans.length > 0 ? readMelody(melody, spans, k) : []),
    [nct, spans, melody, k],
  );
  const bassReadings = useMemo(
    () => (nct && spans.length > 0 && bass.length > 0 ? readMelody(bass, spans, k) : []),
    [nct, spans, bass, k],
  );

  const above = melody.map((_, i) => {
    if (!shown) return undefined;
    const given = labels[i];
    if (given) return given;
    const r = readings[i];
    if (!r || r.kind === 'chordTone' || r.kind === 'rest') return undefined;
    if (r.kind === 'unexplained') return '?';
    return r.kind === 'suspension' && r.figure ? r.figure : NCT_LABELS[r.kind];
  });
  const markList: (CpMark | undefined)[] = [];
  for (const i of marks) markList[i] = 'selected';
  const starts = onsets(bass);
  const lines = [
    melodyStaffLine(name, melodyClef(melody), melody, markList, { above }),
    ...(bass.length > 0
      ? [
          melodyStaffLine('Bass', 'bass', bass, [], {
            above: bassReadings.map((r) =>
              shown && r.kind === 'pedal' ? NCT_LABELS.pedal : undefined,
            ),
            below: starts.map((t) => {
              const label = spans.find((s) => s.start === t)?.label;
              return label ? prettyNumeral(label) : undefined;
            }),
          }),
        ]
      : []),
  ];
  const explained = shown
    ? [
        ...readings.flatMap((r, i) =>
          r.kind === 'chordTone' || r.kind === 'rest' ? [] : [describeReading(melody, i, r)],
        ),
        ...bassReadings.flatMap((r, i) =>
          r.kind === 'pedal' ? [`In the bass: ${describeReading(bass, i, r)}`] : [],
        ),
      ]
    : [];
  const play = () => {
    stop.current?.();
    stop.current = audio.playTimed([
      ...harmonySound(spans, QUARTER, { bass, melody, key: k }),
      ...melodySound(bass, QUARTER),
      ...melodySound(melody, QUARTER),
    ]);
  };
  const label = `${caption ?? `A melody in ${formatKey(k)}`}${shown ? '' : ' (labels hidden)'}`;
  return (
    <figure className={styles.example}>
      <div className={styles.staffWrap}>
        <Staff clef="treble" keySignature={k} columns={[]} lines={lines} label={label} />
      </div>
      <p>
        <Button onClick={play}>▶ Play</Button>
        {!shown && (
          <>
            {' '}
            <Button
              onClick={() => {
                setShown(true);
              }}
            >
              Show the analysis
            </Button>
          </>
        )}
      </p>
      {explained.length > 0 && (
        <ul className={styles.steps} aria-label="The non-chord tones">
          {explained.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
