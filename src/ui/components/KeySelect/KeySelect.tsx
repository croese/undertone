/** Key selector: "Auto" (with the detected key) or any key up to seven sharps or flats. */
import { useId } from 'react';
import { allKeys, formatKey, type KeyContext, keyId, parseKeyId } from '../../../engine/key';
import styles from './KeySelect.module.css';

export interface KeySelectProps {
  /** null = auto-detect. */
  value: KeyContext | null;
  detected: KeyContext | null;
  onChange: (key: KeyContext | null) => void;
}

const AUTO = 'auto';

export function KeySelect({ value, detected, onChange }: KeySelectProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Key</label>
      <select
        id={id}
        value={value ? keyId(value) : AUTO}
        onChange={(e) => {
          onChange(e.target.value === AUTO ? null : parseKeyId(e.target.value));
        }}
      >
        <option value={AUTO}>
          Auto (
          {detected ? `detected: ${formatKey(detected)}` : 'play a few notes; C major until then'})
        </option>
        <optgroup label="Major">
          {allKeys('major').map((k) => (
            <option key={keyId(k)} value={keyId(k)}>
              {formatKey(k)}
            </option>
          ))}
        </optgroup>
        <optgroup label="Minor">
          {allKeys('minor').map((k) => (
            <option key={keyId(k)} value={keyId(k)}>
              {formatKey(k)}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}
