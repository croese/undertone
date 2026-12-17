/**
 * Answer by writing four parts (M7): SatbEntry with the numerals under the columns, then Check (or Enter).
 * Write and play questions both use it: SatbEntry takes clicks, letter keys and played chords. The embellish
 * drill (M7b) gives every note and asks for non-chord tones: `notesLocked` and `offerNcts`.
 */
import { useRef } from 'react';
import type { AnswerSpec } from '../../../exercises/framework/types';
import type { Embellishment } from '../../../engine/embellishment';
import type { Pitch } from '../../../engine/pitch';
import { Button } from '../Button';
import { SatbEntry } from '../SatbEntry/SatbEntry';
import type { NctSlots, Slots } from '../SatbEntry/satbModel';
import styles from './Drill.module.css';

type SatbSpec = Extract<AnswerSpec, { kind: 'satb' }>;

const toSlots = (c: readonly (Pitch | null)[]): Slots => [
  c[0] ?? null,
  c[1] ?? null,
  c[2] ?? null,
  c[3] ?? null,
];

export function SatbAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: SatbSpec;
  disabled: boolean;
  onAnswer: (columns: (Pitch | null)[][], ncts?: (Embellishment | null)[][]) => void;
}) {
  const initial = spec.given.some((c) => c.some((p) => p !== null)) ? spec.given.map(toSlots) : [];
  // A ref, not state: Check reads the latest value even if Enter comes right after the last edit.
  const latest = useRef<readonly Slots[]>(initial);
  const latestNcts = useRef<readonly NctSlots[]>([]);
  const submit = () => {
    if (disabled) return;
    const columns = latest.current.map((c) => [...c]);
    if (spec.offerNcts)
      onAnswer(
        columns,
        latestNcts.current.map((r) => [...r]),
      );
    else onAnswer(columns);
  };
  return (
    <div
      className={styles.staffAnswer}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.repeat) {
          e.preventDefault();
          submit();
        }
      }}
    >
      <SatbEntry
        keySignature={spec.keySignature}
        label="Your four parts"
        initial={initial}
        keepGiven
        maxColumns={spec.labels.length}
        under={spec.labels}
        onChange={(v, n) => {
          latest.current = v;
          latestNcts.current = n;
        }}
        offerNcts={spec.offerNcts ?? false}
        notesLocked={spec.notesLocked ?? false}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
