/**
 * Lesson widget, ch. 26–29 (M7): the live voice-leading checker in a lesson. It can start with a
 * progression to fix (`notes`, each column bass, tenor, alto, soprano) and checks only the rules taught so
 * far: chapter 26's (`rules="triads"`) or all of them. `ncts` (ch. 28) offers non-chord tones for the selected
 * note.
 *
 * <PartWriting keySig="C-major" notes="C3+G3+E4+C5 F3+C4+F4+A4" rules="triads" caption="Fix the 5ths." />
 */
import { useState } from 'react';
import { ALL_RULES, TRIAD_RULES } from '../../../engine/voiceLeading';
import type { Slots } from '../SatbEntry/satbModel';
import { VoiceLeadingChecker } from '../VoiceLeadingChecker/VoiceLeadingChecker';
import { keyFromProp } from './keyFromProp';
import { parseColumns } from './notesText';
import styles from './Lesson.module.css';

export interface PartWritingProps {
  keySig?: string;
  notes?: string;
  rules?: 'triads' | 'all';
  caption?: string;
  ncts?: boolean;
}

export function PartWriting({
  keySig,
  notes,
  rules = 'all',
  caption,
  ncts = false,
}: PartWritingProps) {
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [initial] = useState<Slots[]>(() =>
    parseColumns(notes ?? '').map((c) => [c[0] ?? null, c[1] ?? null, c[2] ?? null, c[3] ?? null]),
  );
  return (
    <figure className={styles.example}>
      <VoiceLeadingChecker
        keyContext={key}
        onKeyChange={setKey}
        initial={initial}
        rules={rules === 'triads' ? TRIAD_RULES : ALL_RULES}
        label={caption ?? 'Four-part writing'}
        offerNcts={ncts}
      />
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
