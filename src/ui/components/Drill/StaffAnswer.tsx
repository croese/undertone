/**
 * Answer by writing on a staff (StaffEntry), then Check (or Enter). With one note a column (a melody, a scale), the given
 * notes are a fixed start. With more, they're there to be built on (a chord over a bass note), so they can be edited.
 */
import { useRef } from 'react';
import type { AnswerSpec } from '../../../exercises/framework/types';
import type { Pitch } from '../../../engine/pitch';
import { Button } from '../Button';
import { StaffEntry } from '../StaffEntry/StaffEntry';
import styles from './Drill.module.css';

type StaffSpec = Extract<AnswerSpec, { kind: 'staff' }>;

export function StaffAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: StaffSpec;
  disabled: boolean;
  onAnswer: (columns: Pitch[][]) => void;
}) {
  // A ref, not state: Check reads the latest value even if Enter comes right after the last edit.
  const latest = useRef<Pitch[][]>(spec.given);
  const submit = () => {
    if (!disabled) onAnswer(latest.current);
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
      <StaffEntry
        clef={spec.clef}
        keySignature={spec.keySignature}
        label="Your answer"
        initial={spec.given}
        lockedColumns={spec.maxNotesPerColumn === 1 ? spec.given.length : 0}
        {...(spec.playedAs ? { playedAs: spec.playedAs } : {})}
        maxColumns={spec.maxColumns}
        maxNotesPerColumn={spec.maxNotesPerColumn}
        onChange={(v) => {
          latest.current = v;
        }}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
