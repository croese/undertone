/**
 * The help under a staff you write on: a hint that changes with focus, then the keys. The hint's box also has room for
 * the text it isn't showing. Pressing Check takes the focus away, and if the hint then lost a line (as on a phone), the
 * button moved before the click landed, and the first press did nothing (PR 28 review).
 */
import type { ReactNode } from 'react';
import styles from './StaffEntry.module.css';

export function EntryHelp({
  id,
  focused,
  status,
  idle,
  children,
}: {
  id: string;
  focused: boolean;
  /** Shown while the staff has the focus. */
  status: string;
  /** Shown while it hasn't. */
  idle: string;
  /** The keys. */
  children: ReactNode;
}) {
  return (
    <p id={id} className={styles.help}>
      <span className={styles.hint} data-other={focused ? idle : status}>
        <span>{focused ? status : idle}</span>
      </span>{' '}
      {children}
    </p>
  );
}
