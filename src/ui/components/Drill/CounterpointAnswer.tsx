/** Answer by writing a species counterpoint (M7c): CounterpointEntry against the c.f., then Check (or Enter). */
import { useRef } from 'react';
import type { CpLine } from '../../../engine/counterpoint';
import type { Pitch } from '../../../engine/pitch';
import type { AnswerSpec } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { CounterpointEntry } from '../Counterpoint/CounterpointEntry';
import styles from './Drill.module.css';

type CounterpointSpec = Extract<AnswerSpec, { kind: 'counterpoint' }>;

export function CounterpointAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: CounterpointSpec;
  disabled: boolean;
  onAnswer: (line: (Pitch | null)[]) => void;
}) {
  // A ref, not state: Check reads the latest value even if Enter comes right after the last edit.
  const latest = useRef<CpLine>([]);
  const submit = () => {
    if (!disabled) onAnswer([...latest.current]);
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
      <CounterpointEntry
        exercise={spec.exercise}
        label="Your counterpoint"
        onChange={(line) => {
          latest.current = line;
        }}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
