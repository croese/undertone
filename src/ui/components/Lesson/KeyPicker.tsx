/** A key chooser for lesson widgets: every key with up to seven sharps or flats, in major and/or minor. */
import { useId } from 'react';
import { allKeys, formatKey, type KeyContext, keyId, parseKeyId } from '../../../engine/key';
import styles from './Lesson.module.css';

export function KeyPicker({
  value,
  onChange,
  modes = ['major', 'minor'],
  label = 'Key',
}: {
  value: KeyContext;
  onChange: (key: KeyContext) => void;
  modes?: readonly KeyContext['mode'][];
  /** When a widget has two ("From key", "To key"). */
  label?: string;
}) {
  const id = useId();
  const keys = modes.flatMap((m) => allKeys(m));
  return (
    <span className={styles.controls}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={keyId(value)}
        onChange={(e) => {
          onChange(parseKeyId(e.target.value));
        }}
      >
        {keys.map((k) => (
          <option key={keyId(k)} value={keyId(k)}>
            {formatKey(k)}
          </option>
        ))}
      </select>
    </span>
  );
}
