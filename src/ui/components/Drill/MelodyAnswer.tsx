/**
 * Answer by writing a melody with its rhythm (M6b melodic dictation): StaffEntry's pitched rhythm mode,
 * in the key and meter given, from the given first note, which can't be changed. Then Check (or Enter).
 */
import { useRef } from 'react';
import type { Pitch } from '../../../engine/pitch';
import type { RhythmEvent } from '../../../engine/rhythm';
import type { AnswerSpec } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { StaffEntry } from '../StaffEntry/StaffEntry';
import styles from './Drill.module.css';

type MelodySpec = Extract<AnswerSpec, { kind: 'melody' }>;

export function MelodyAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: MelodySpec;
  disabled: boolean;
  onAnswer: (columns: Pitch[][], events: RhythmEvent[]) => void;
}) {
  // Refs, not state: Check reads the latest value even if Enter comes right after the last edit.
  const columns = useRef<Pitch[][]>(spec.given.map((p) => [p]));
  const events = useRef<RhythmEvent[]>(spec.givenRhythm);
  const submit = () => {
    if (!disabled) onAnswer(columns.current, events.current);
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
        label="Your melody"
        maxNotesPerColumn={1}
        maxColumns={24 * spec.bars}
        rhythm={{ timeSignature: spec.timeSignature, bars: spec.bars }}
        initial={spec.given.map((p) => [p])}
        initialRhythm={spec.givenRhythm}
        lockedColumns={spec.given.length}
        onChange={(c) => {
          columns.current = c;
        }}
        onRhythmChange={(e) => {
          events.current = e;
        }}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
