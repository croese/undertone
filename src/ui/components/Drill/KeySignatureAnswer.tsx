/** Answer by writing a key signature (KeySignatureEntry), then Check (or Enter). */
import { useState } from 'react';
import type { AnswerSpec, PlacedAccidental } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { KeySignatureEntry } from '../KeySignatureEntry/KeySignatureEntry';
import styles from './Drill.module.css';

type KeySignatureSpec = Extract<AnswerSpec, { kind: 'keySignature' }>;

export function KeySignatureAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: KeySignatureSpec;
  disabled: boolean;
  onAnswer: (accidentals: PlacedAccidental[]) => void;
}) {
  const [accidentals, setAccidentals] = useState<PlacedAccidental[]>([]);
  const submit = () => {
    if (!disabled) onAnswer(accidentals);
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
      <KeySignatureEntry
        clef={spec.clef}
        label="Your key signature"
        maxAccidentals={spec.maxAccidentals}
        disabled={disabled}
        onChange={setAccidentals}
      />
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
