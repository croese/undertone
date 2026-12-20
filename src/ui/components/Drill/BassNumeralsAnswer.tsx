/**
 * Harmonic dictation's answer (M10): the bass line on a bass staff (StaffEntry: click, type A–G or play it) and a
 * Roman numeral for each chord, in any order, then Check (or Enter). A numeral goes to the chosen chord and moves on
 * to the next one without a numeral; the given first chord can't be changed; number keys pick the numerals, so they work while the staff has the focus.
 */
import { useEffect, useRef, useState } from 'react';
import type { Pitch } from '../../../engine/pitch';
import type { AnswerSpec } from '../../../exercises/framework/types';
import { isTextEntryTarget } from '../../../io/midi/qwerty';
import { Button } from '../Button';
import { StaffEntry } from '../StaffEntry/StaffEntry';
import styles from './Drill.module.css';

type Numerals = (string | null)[];

/** The number key for the option at `i`: 1–9, then 0. */
const keyFor = (i: number) => (i < 9 ? String(i + 1) : i === 9 ? '0' : null);

/** The next chord after `from` without a numeral, going round to the start; `from` itself when there is none. */
function nextEmpty(numerals: Numerals, from: number): number {
  for (let step = 1; step < numerals.length; step++) {
    const i = (from + step) % numerals.length;
    if (numerals[i] === null) return i;
  }
  return from;
}

export function BassNumeralsAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: Extract<AnswerSpec, { kind: 'bassNumerals' }>;
  disabled: boolean;
  onAnswer: (bass: Pitch[], numerals: Numerals) => void;
}) {
  const { given, length, options } = spec;
  const [initial] = useState(() => [[given.bass]]);
  // A ref, not state: Check reads the latest notes even if Enter comes right after the last edit.
  const bass = useRef<Pitch[][]>(initial);
  const [numerals, setNumerals] = useState<Numerals>(() =>
    Array.from({ length }, (_, i) => (i === 0 ? given.numeral : null)),
  );
  const [chord, setChord] = useState(1);
  const root = useRef<HTMLDivElement>(null);
  const labelOf = (id: string | null) => options.find((o) => o.id === id);

  const choose = (id: string) => {
    const next = numerals.map((n, i) => (i === chord ? id : n));
    setNumerals(next);
    setChord(nextEmpty(next, chord));
  };
  const submit = () => {
    if (disabled) return;
    onAnswer(
      bass.current.flatMap((column) => column.slice(0, 1)),
      numerals,
    );
  };

  // Caught first, like NumbersAnswer's keys, so that a number doesn't also play the computer-keyboard piano.
  const handlers = useRef({ choose, submit });
  useEffect(() => {
    handlers.current = { choose, submit };
  });
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // This answer's own staff counts as text entry (its letters are notes), but it has no use for numbers.
      const ownStaff = e.target instanceof Node && !!root.current?.contains(e.target);
      if (!ownStaff && isTextEntryTarget(e.target)) return;
      const option = options.find((_, i) => keyFor(i) === e.key);
      // Enter on a focused button presses that button.
      const check = e.key === 'Enter' && !(e.target instanceof HTMLButtonElement);
      if (!option && !check) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (option) handlers.current.choose(option.id);
      else handlers.current.submit();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [disabled, options]);

  return (
    <div ref={root} className={styles.staffAnswer}>
      <StaffEntry
        clef="bass"
        keySignature={spec.keySignature}
        label="Your bass line"
        initial={initial}
        lockedColumns={1}
        maxColumns={length}
        maxNotesPerColumn={1}
        onChange={(v) => {
          bass.current = v;
        }}
      />
      <div
        className={styles.numerals}
        // Clicking a button leaves the focus on the staff, so played notes still go there.
        onMouseDown={(e) => {
          e.preventDefault();
        }}
      >
        <div
          className={styles.numeralSlots}
          role="group"
          aria-label="Your numerals"
          style={{ gridTemplateColumns: `repeat(${String(length)}, minmax(0, 1fr))` }}
        >
          {numerals.map((n, i) => {
            const option = labelOf(n);
            const spoken = option ? (option.longLabel ?? option.label) : 'no numeral yet';
            return (
              <Button
                key={i}
                className={styles.numeralSlot}
                pressed={i === chord}
                disabled={disabled || i === 0}
                aria-label={`Chord ${String(i + 1)}: ${spoken}${i === 0 ? ' (given)' : ''}`}
                onClick={() => {
                  setChord(i);
                }}
              >
                <span className={styles.shortcut}>{i + 1}</span>
                <span>{option?.label ?? '?'}</span>
              </Button>
            );
          })}
        </div>
        <div
          className={styles.choices}
          role="group"
          aria-label={`Numeral for chord ${String(chord + 1)}`}
        >
          {options.map((o, i) => (
            <Button
              key={o.id}
              disabled={disabled}
              pressed={numerals[chord] === o.id}
              aria-label={o.longLabel ?? o.label}
              onClick={() => {
                choose(o.id);
              }}
            >
              {o.label} {keyFor(i) !== null && <kbd className={styles.shortcut}>{keyFor(i)}</kbd>}
            </Button>
          ))}
        </div>
      </div>
      <Button variant="primary" onClick={submit} disabled={disabled}>
        Check <kbd className={styles.shortcutInline}>Enter</kbd>
      </Button>
    </div>
  );
}
