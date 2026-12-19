/**
 * Answer with a row of numbers (M9c, set theory): press the buttons or type. Digits enter themselves, T and E enter
 * 10 and 11 (as prime forms write them), Backspace takes the last one off and Enter checks. Like ChoiceAnswer, the keys
 * are caught in the capture phase, so E and T don't also play the computer-keyboard piano.
 */
import { useEffect, useState } from 'react';
import { formatPrime, formatSet, formatVector, pcDigit } from '../../../engine/setTheory';
import type { AnswerSpec, NumbersFormat } from '../../../exercises/framework/types';
import { isTextEntryTarget } from '../../../io/midi/qwerty';
import { Button } from '../Button';
import styles from './Drill.module.css';

/** More than any answer needs: twelve pitch classes. */
const MOST = 12;

function shown(values: readonly number[], format: NumbersFormat, length?: number): string {
  if (format === 'prime') return formatPrime(values).replace(')', '_)');
  if (format === 'vector') return formatVector(values) + '_'.repeat((length ?? 6) - values.length);
  if (format === 'set')
    return `${formatSet(values).slice(0, -1)}${values.length > 0 ? ', ' : ''}_]`;
  return [...values.map(String), ...(values.length < (length ?? MOST) ? ['_'] : [])].join(', ');
}

export function NumbersAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: Extract<AnswerSpec, { kind: 'numbers' }>;
  disabled: boolean;
  onAnswer: (values: number[]) => void;
}) {
  const { format, length } = spec;
  const [values, setValues] = useState<number[]>([]);
  // A count of intervals is one digit; everything else is a pitch class.
  const keys = Array.from({ length: format === 'vector' ? 10 : 12 }, (_, n) => n);
  const full = values.length >= (length ?? MOST);
  const ready = length === undefined ? values.length > 0 : full;

  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTextEntryTarget(e.target)) return;
      const k = e.key.toLowerCase();
      const n = /^\d$/.test(k) ? Number(k) : k === 't' ? 10 : k === 'e' ? 11 : null;
      if (n !== null) {
        if (!e.repeat && !full && n < (format === 'vector' ? 10 : 12)) setValues([...values, n]);
      } else if (k === 'backspace') setValues(values.slice(0, -1));
      // Enter on a focused button presses that button.
      else if (k === 'enter' && !(e.target instanceof HTMLButtonElement)) {
        if (ready && !e.repeat) onAnswer(values);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [disabled, values, full, ready, format, onAnswer]);

  return (
    <div
      className={styles.numbers}
      role="group"
      aria-label="Your answer"
      // Clicking a button leaves focus where it was, so Enter still checks.
      onMouseDown={(e) => {
        e.preventDefault();
      }}
    >
      <p className={styles.numbersRow} aria-live="polite" data-testid="numbers-row">
        {shown(values, format, length)}
      </p>
      <div className={styles.numbersKeys}>
        {keys.map((n) => (
          <Button
            key={n}
            disabled={disabled || full}
            onClick={() => {
              setValues([...values, n]);
            }}
          >
            {n}
            {n > 9 && <kbd className={styles.shortcut}>{pcDigit(n)}</kbd>}
          </Button>
        ))}
      </div>
      {!disabled && (
        <div className={styles.row}>
          <Button
            disabled={values.length === 0}
            onClick={() => {
              setValues(values.slice(0, -1));
            }}
          >
            Undo
          </Button>
          <Button
            disabled={values.length === 0}
            onClick={() => {
              setValues([]);
            }}
          >
            Clear
          </Button>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={() => {
              onAnswer(values);
            }}
          >
            Check
          </Button>
        </div>
      )}
    </div>
  );
}
