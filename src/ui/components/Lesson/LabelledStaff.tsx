/**
 * A staff with text under each column (`under`) or between neighbouring columns (`between`, e.g. W and H
 * steps), placed from the staff's reported layout. The labels are also given as text for screen readers.
 *
 * Staff redraws whenever its `columns` or `keySignature` change identity, and each drawing reports a layout
 * that this component stores. So both are memoized by content here, and an unchanged layout is kept:
 * otherwise draw → setLayout → re-render → new arrays → draw again, forever.
 */
import { useMemo, useState } from 'react';
import { keyId, type KeyContext, parseKeyId } from '../../../engine/key';
import { formatPitch, parsePitch, type Pitch } from '../../../engine/pitch';
import { Staff } from '../Staff/Staff';
import type { StaffClef, StaffLayout } from '../Staff/types';
import styles from './Lesson.module.css';

export interface LabelledStaffProps {
  columns: readonly (readonly Pitch[])[];
  clef: StaffClef;
  keySignature?: KeyContext;
  under?: readonly string[];
  between?: readonly string[];
  label: string;
  width?: number;
}

export function LabelledStaff({
  columns,
  clef,
  keySignature,
  under = [],
  between = [],
  label,
  width,
}: LabelledStaffProps) {
  const [layout, setLayout] = useState<StaffLayout | null>(null);
  const xs = layout?.columnX ?? [];
  const notesKey = columns.map((c) => c.map(formatPitch).join('+')).join(' ');
  const keyKey = keySignature ? keyId(keySignature) : '';
  const staffColumns = useMemo(
    () =>
      notesKey
        ? notesKey
            .split(' ')
            .map((c) => ({ notes: c.split('+').map((n) => ({ pitch: parsePitch(n) })) }))
        : [],
    [notesKey],
  );
  const signature = useMemo(() => (keyKey ? parseKeyId(keyKey) : undefined), [keyKey]);
  const onLayout = (next: StaffLayout) => {
    setLayout((prev) =>
      prev && prev.columnX.join() === next.columnX.join() && prev.height === next.height
        ? prev
        : next,
    );
  };
  const w = width ?? Math.max(180, 70 + columns.length * 46 + (keySignature ? 60 : 0));
  const hasLabels = under.length > 0 || between.length > 0;
  return (
    <div className={styles.staffWrap}>
      <Staff
        clef={clef}
        keySignature={signature}
        columns={staffColumns}
        width={w}
        label={label}
        onLayout={onLayout}
      />
      {hasLabels && (
        <>
          <div className={styles.labels} style={{ width: w }} aria-hidden="true">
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
            {under.length > 0 && `Labels: ${under.join(', ')}. `}
            {between.length > 0 && `Steps: ${between.join(', ')}.`}
          </p>
        </>
      )}
    </div>
  );
}
