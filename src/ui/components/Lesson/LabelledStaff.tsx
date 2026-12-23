/**
 * A staff with text over each column (`over`, e.g. chord symbols), under each column (`under`) or between neighbouring columns (`between`, e.g. W and H
 * steps), placed from the staff's reported layout. The labels are also given as text for screen readers.
 * A label with a line break stacks two lines (a pivot chord's two numerals, M6c).
 *
 * Staff redraws whenever its `columns` or `keySignature` change identity, and each drawing reports a layout
 * that this component stores. So both are memoized by content here, and an unchanged layout is kept:
 * otherwise draw → setLayout → re-render → new arrays → draw again, forever.
 */
import { useMemo, useState } from 'react';
import { keyId, type KeyContext, parseKeyId } from '../../../engine/key';
import { formatPitch, parsePitch, type Pitch, staffStep } from '../../../engine/pitch';
import { formatRhythm, parseRhythm, type RhythmEvent } from '../../../engine/rhythm';
import type { Embellishment } from '../../../engine/embellishment';
import { Staff } from '../Staff/Staff';
import { VOICE_NAMES } from '../../../engine/voiceLeading';
import type { NoteMark, StaffClef, StaffLayout, StaffRhythm } from '../Staff/types';
import styles from './Lesson.module.css';

export interface LabelledStaffProps {
  columns: readonly (readonly Pitch[])[];
  clef: StaffClef;
  keySignature?: KeyContext;
  under?: readonly string[];
  /** Over the staff, one per column: a lead sheet's chord symbols. Empty: none there. */
  over?: readonly string[];
  between?: readonly string[];
  label: string;
  width?: number;
  /** Durations, one per column (M5). With `rhythm.rhythmOnly`, `columns` may be empty. */
  durations?: readonly RhythmEvent[];
  rhythm?: StaffRhythm;
  /**
   * Four-part writing (M7): each column's notes are bass, tenor, alto, soprano, drawn as a chorale. `marks`
   * colours some of them ("column:voice" → mark, columns from 0, voices 0 bass … 3 soprano).
   */
  satb?: boolean;
  marks?: ReadonlyMap<string, NoteMark>;
  /** Four-part non-chord tones (M7b), by column, then voice. */
  ncts?: readonly (readonly (Embellishment | null)[])[] | null;
}

/**
 * Extra width for a chord (M9c): noteheads a 2nd apart sit side by side, and each accidental after the first may need a
 * column of its own (a double flat is wider still, and a third one reaches the chord before). Without it, two clusters ran off the end of the staff.
 */
function chordCrowding(notes: readonly Pitch[]): number {
  const steps = notes.map(staffStep).sort((a, b) => a - b);
  const displaced = steps.some((s, i) => s - (steps[i - 1] ?? -Infinity) <= 1);
  const accidentals = notes.filter((n) => n.accidental !== 0).length;
  const doubleFlats = accidentals > 1 ? notes.filter((n) => n.accidental === -2).length : 0;
  return (
    (displaced ? 16 : 0) +
    Math.max(0, accidentals - 1) * 12 +
    doubleFlats * 20 +
    (accidentals > 2 ? 24 : 0)
  );
}

export function LabelledStaff({
  columns,
  clef,
  keySignature,
  under = [],
  over = [],
  between = [],
  label,
  width,
  durations,
  rhythm,
  satb = false,
  marks,
  ncts,
}: LabelledStaffProps) {
  const [layout, setLayout] = useState<StaffLayout | null>(null);
  const xs = layout?.columnX ?? [];
  const notesKey = columns.map((c) => c.map(formatPitch).join('+')).join(' ');
  const keyKey = keySignature ? keyId(keySignature) : '';
  const rhythmKey = durations ? formatRhythm(durations) : '';
  const marksKey = marks ? [...marks].map(([k, m]) => `${k}=${m}`).join(' ') : '';
  const nctsKey = ncts
    ? ncts
        .map((c) =>
          c.map((e) => (e ? `${e.onBeat ? '<' : '>'}${formatPitch(e.pitch)}` : '-')).join('+'),
        )
        .join(' ')
    : '';
  const staffColumns = useMemo(() => {
    const markOf = new Map(
      marksKey ? marksKey.split(' ').map((e) => e.split('=') as [string, NoteMark]) : [],
    );
    const nctOf = nctsKey ? nctsKey.split(' ').map((c) => c.split('+')) : [];
    const pitched = notesKey
      ? notesKey.split(' ').map((c, i) => ({
          // A column can be empty: a chord with no bass note written (M10).
          notes: (c ? c.split('+') : []).map((n, v) => {
            const mark = markOf.get(`${String(i)}:${String(v)}`);
            const e = nctOf[i]?.[v];
            return {
              pitch: parsePitch(n),
              ...(satb ? { voice: VOICE_NAMES[v] ?? 'soprano' } : {}),
              ...(mark ? { mark } : {}),
              ...(e && e !== '-'
                ? { nct: { pitch: parsePitch(e.slice(1)), onBeat: e[0] === '<' } }
                : {}),
            };
          }),
        }))
      : [];
    if (!rhythmKey) return pitched;
    return parseRhythm(rhythmKey).map((e, i) => ({
      notes: pitched[i]?.notes ?? [],
      duration: e.duration,
      ...(e.rest ? { rest: true } : {}),
      ...(e.tie ? { tie: true } : {}),
    }));
  }, [notesKey, rhythmKey, marksKey, nctsKey, satb]);
  const signature = useMemo(() => (keyKey ? parseKeyId(keyKey) : undefined), [keyKey]);
  const onLayout = (next: StaffLayout) => {
    setLayout((prev) =>
      prev && prev.columnX.join() === next.columnX.join() && prev.height === next.height
        ? prev
        : next,
    );
  };
  const count = Math.max(columns.length, durations?.length ?? 0);
  // Two eighths need a little more room than a quarter.
  const perColumn = satb ? (nctsKey ? 76 : 60) : 46;
  const crowding = columns.reduce((sum, c) => sum + chordCrowding(c), 0);
  const w = width ?? Math.max(180, 70 + count * perColumn + crowding + (keySignature ? 60 : 0));
  const hasLabels = under.length > 0 || between.length > 0;
  const lines = Math.max(1, ...[...under, ...between].map((l) => l.split('\n').length));
  const spoken = (l: string) => l.trim().replace(/\n/g, ' = ');
  return (
    <div className={styles.staffWrap}>
      {over.length > 0 && (
        <div
          className={`${styles.labels} ${styles.symbols}`}
          style={{ width: w }}
          aria-hidden="true"
        >
          {over.map((l, i) =>
            !l || xs[i] === undefined ? null : (
              <span key={`o${String(i)}`} className={styles.label} style={{ left: xs[i] }}>
                {l}
              </span>
            ),
          )}
        </div>
      )}
      <Staff
        clef={clef}
        keySignature={signature}
        columns={staffColumns}
        rhythm={rhythm}
        width={w}
        label={label}
        onLayout={onLayout}
      />
      {over.length > 0 && (
        <p className="visually-hidden">Chords: {over.filter(Boolean).join(', ')}.</p>
      )}
      {hasLabels && (
        <>
          <div
            className={styles.labels}
            style={{ width: w, ...(lines > 1 ? { height: `${String(lines * 1.4 + 0.2)}em` } : {}) }}
            aria-hidden="true"
          >
            {under.map((l, i) =>
              xs[i] === undefined ? null : (
                <span key={`u${String(i)}`} className={styles.label} style={{ left: xs[i] }}>
                  {l}
                </span>
              ),
            )}
            {between.map((l, i) => {
              const a = xs[i];
              const b = xs[i + 1];
              return a === undefined || b === undefined ? null : (
                <span key={`b${String(i)}`} className={styles.label} style={{ left: (a + b) / 2 }}>
                  {l}
                </span>
              );
            })}
          </div>
          <p className="visually-hidden">
            {under.length > 0 && `Labels: ${under.map(spoken).join(', ')}. `}
            {between.length > 0 && `Steps: ${between.map(spoken).join(', ')}.`}
          </p>
        </>
      )}
    </div>
  );
}
