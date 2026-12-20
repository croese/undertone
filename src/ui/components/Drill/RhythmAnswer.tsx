/** Answer by writing a rhythm on a one-line staff (M5b): StaffEntry's rhythm mode, then Check (or Enter). */
import { useRef } from 'react';
import type { RhythmEvent } from '../../../engine/rhythm';
import type { AnswerSpec } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { StaffEntry } from '../StaffEntry/StaffEntry';
import styles from './Drill.module.css';

type RhythmSpec = Extract<AnswerSpec, { kind: 'rhythm' }>;

export function RhythmAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: RhythmSpec;
  disabled: boolean;
  onAnswer: (events: RhythmEvent[]) => void;
}) {
  // A ref, not state: Check reads the latest value even if Enter comes right after the last edit.
  const latest = useRef<RhythmEvent[]>(spec.given);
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
        clef="treble"
        label="Your rhythm"
        rhythm={{ timeSignature: spec.timeSignature, rhythmOnly: true, bars: spec.bars }}
        initialRhythm={spec.given}
        lockedColumns={spec.given.length}
        maxColumns={24 * spec.bars}
        onRhythmChange={(events) => {
          latest.current = events;
        }}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
