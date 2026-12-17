/**
 * The live voice-leading checker (M7): write four parts on the grand staff (click, type or play) and see
 * every broken part-writing rule at once, marked on the staff and explained in a list. Errors and warnings
 * are told apart in words, not only by colour. Used in the Sandbox and in the chapter 26–27 lessons, where a
 * lesson can start it with a progression to fix and the rules taught so far.
 */
import { useMemo, useRef, useState } from 'react';
import type { KeyContext } from '../../../engine/key';
import { choraleSound } from '../../../engine/embellishment';
import { pitchToMidi } from '../../../engine/pitch';
import { ALL_RULES, type RuleId } from '../../../engine/voiceLeading';
import { useServices } from '../../../app/useServices';
import { Button } from '../Button';
import { KeyPicker } from '../Lesson/KeyPicker';
import type { NctSlots, Slots } from '../SatbEntry/satbModel';
import { SatbEntry } from '../SatbEntry/SatbEntry';
import { checkColumns, labelColumns } from './checkColumns';
import styles from './VoiceLeadingChecker.module.css';

export interface VoiceLeadingCheckerProps {
  keyContext: KeyContext;
  /** Offer a key picker that calls this (a lesson's example keeps its key; the Sandbox has its own). */
  onKeyChange?: (key: KeyContext) => void;
  /** Notes to start with (a progression to fix). */
  initial?: Slots[];
  /** The rules to check (a chapter's); all by default. */
  rules?: readonly RuleId[];
  label?: string;
  /** Offer non-chord tones for the selected note (M7b: the Sandbox, and lessons from chapter 28). */
  offerNcts?: boolean;
}

export function VoiceLeadingChecker({
  keyContext: key,
  onKeyChange,
  initial,
  rules = ALL_RULES,
  label = 'Four-part writing',
  offerNcts = false,
}: VoiceLeadingCheckerProps) {
  const { audio } = useServices();
  const [columns, setColumns] = useState<Slots[]>(initial ?? []);
  const [ncts, setNcts] = useState<NctSlots[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const check = useMemo(
    () => checkColumns(columns, key, rules, [], ncts),
    [columns, key, rules, ncts],
  );
  const under = useMemo(() => labelColumns(columns, key), [columns, key]);
  const errors = check.violations.filter((v) => v.severity === 'error');
  const warnings = check.violations.filter((v) => v.severity === 'warning');

  const play = () => {
    stopRef.current?.();
    // With non-chord tones, each voice plays its own eighths.
    if (ncts.some((r) => r.some((e) => e))) {
      stopRef.current = audio.playTimed(
        choraleSound(
          columns.map((voices, i) => ({
            voices,
            ncts: ncts[i] ?? [],
          })),
        ),
      );
      return;
    }
    const steps = columns.map((c) => c.flatMap((p) => (p ? [pitchToMidi(p)] : [])));
    stopRef.current = audio.playSteps(steps, 0.9);
  };

  const summary =
    check.complete === 0
      ? 'Write a chord in all four voices to check it.'
      : errors.length + warnings.length === 0
        ? `No errors or warnings in ${String(check.complete)} chord${check.complete === 1 ? '' : 's'}.`
        : `${String(errors.length)} error${errors.length === 1 ? '' : 's'}, ${String(warnings.length)} warning${warnings.length === 1 ? '' : 's'}.`;

  return (
    <section className={styles.checker} aria-label={label}>
      {onKeyChange && (
        <p className={styles.controls}>
          <KeyPicker value={key} onChange={onKeyChange} />
        </p>
      )}
      <SatbEntry
        // A new key (the Sandbox detects one as you play) redraws the signature; the notes stay.
        keySignature={key}
        label={label}
        initial={columns}
        onChange={(c, n) => {
          setColumns(c);
          setNcts(n);
        }}
        offerNcts={offerNcts}
        under={under}
        marks={check.marks}
      />
      <div className={styles.row}>
        <Button onClick={play} disabled={columns.length === 0}>
          Play
        </Button>
        <p className={styles.summary} aria-live="polite">
          {summary}
        </p>
      </div>
      {check.violations.length > 0 && (
        <ul className={styles.findings}>
          {check.violations.map((v, i) => (
            <li key={i} data-severity={v.severity}>
              <strong>{v.severity === 'error' ? 'Error' : 'Warning'}:</strong> {v.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
