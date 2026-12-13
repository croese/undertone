/** Multiple-choice answer buttons. Number keys 1–9 pick an option (when not typing on a staff). */
import { useEffect } from 'react';
import type { ChoiceOption } from '../../../exercises/framework/types';
import { isTextEntryTarget } from '../../../io/midi/qwerty';
import { Button } from '../Button';
import styles from './Drill.module.css';

export function ChoiceAnswer({
  options,
  disabled,
  chosen,
  onAnswer,
}: {
  options: ChoiceOption[];
  disabled: boolean;
  chosen?: string;
  onAnswer: (id: string) => void;
}) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTextEntryTarget(e.target)) return;
      const n = Number(e.key);
      const option = Number.isInteger(n) && n >= 1 ? options[n - 1] : undefined;
      if (option) {
        e.preventDefault();
        onAnswer(option.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [disabled, options, onAnswer]);

  return (
    <div className={styles.choices} role="group" aria-label="Answers">
      {options.map((o, i) => (
        <Button
          key={o.id}
          className={styles.choice}
          disabled={disabled}
          pressed={chosen === o.id}
          aria-label={o.longLabel ?? o.label}
          onClick={() => {
            onAnswer(o.id);
          }}
        >
          {i < 9 && <kbd className={styles.shortcut}>{i + 1}</kbd>}
          {o.label}
        </Button>
      ))}
    </div>
  );
}
