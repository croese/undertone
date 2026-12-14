/** "Back up your progress" note for the home page (M4): shown when there's progress and no recent backup. */
import { Link } from 'react-router';
import { backupIsDue } from '../../../state/backup';
import { useBackupStore } from '../../../state/backupStore';
import { useProgressStore } from '../../../state/progressStore';
import { useNow } from '../../useNow';
import styles from '../../../pages/Page.module.css';
import { formatBackupDate } from './formatBackupDate';

export function BackupReminder() {
  const lastBackupAt = useBackupStore((s) => s.lastBackupAt);
  const hasProgress = useProgressStore((s) => s.items.size > 0 || s.lessonRecords.length > 0);
  const now = useNow();
  if (!backupIsDue(lastBackupAt, hasProgress, now)) return null;
  return (
    <p className={styles.notice} data-testid="backup-reminder">
      {lastBackupAt === null
        ? 'Your progress lives only in this browser. '
        : `Last backup: ${formatBackupDate(lastBackupAt)}. `}
      <Link to="/settings#backup">Download a backup</Link> to keep it safe.
    </p>
  );
}
