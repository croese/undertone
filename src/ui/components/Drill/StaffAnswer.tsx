/** Answer by writing on a staff (StaffEntry), then Check (or Enter). */
import { useState } from 'react';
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
  const [columns, setColumns] = useState<Pitch[][]>(spec.given);
  const submit = () => {
    if (!disabled) onAnswer(columns);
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
        maxColumns={spec.maxColumns}
        maxNotesPerColumn={spec.maxNotesPerColumn}
        onChange={setColumns}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
