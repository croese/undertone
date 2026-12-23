/**
 * Multiple-choice answer buttons. Number keys 1–9 pick an option (when not typing on a staff), and so
 * does an option's own `key` (letters for note names). Those are caught in the capture phase and
 * stopped, so the computer-keyboard piano doesn't also play a note for the same key.
 */
import { useEffect } from 'react';
import type { ChoiceOption } from '../../../exercises/framework/types';
import { isTextEntryTarget } from '../../../io/midi/qwerty';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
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
      const option =
        options.find((o) => o.key !== undefined && o.key === e.key.toLowerCase()) ??
        (Number.isInteger(n) && n >= 1 ? options[n - 1] : undefined);
      if (option) {
        e.preventDefault();
        e.stopPropagation();
        onAnswer(option.id);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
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
          {o.key !== undefined
            ? o.key.toUpperCase() !== o.label && (
                <kbd className={styles.shortcut}>{o.key.toUpperCase()}</kbd>
              )
            : i < 9 && <kbd className={styles.shortcut}>{i + 1}</kbd>}
          {o.staff ? (
            <span className={styles.choiceStaff}>
              <Staff
                clef={o.staff.clef}
                keySignature={o.staff.keySignature}
                columns={o.staff.columns}
                lines={o.staff.lines}
                rhythm={o.staff.rhythm}
                // One rest or note needs less room than a whole rhythm.
                width={o.staff.columns.length === 1 ? 110 : 340}
                label={o.label}
              />
              <span>{o.label}</span>
            </span>
          ) : (
            o.label
          )}
        </Button>
      ))}
    </div>
  );
}
