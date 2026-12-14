/** Download a backup of everything now, and remember when (Settings → Backup, and before clearing). */
import { backupFileName, exportBackup } from '../../../state/backup';
import { useBackupStore } from '../../../state/backupStore';
import { downloadFile } from '../MidiExport/downloadFile';

export async function downloadBackup(now = Date.now()): Promise<void> {
  const file = await exportBackup(undefined, now);
  downloadFile(
    new TextEncoder().encode(JSON.stringify(file)),
    backupFileName(now),
    'application/json',
  );
  useBackupStore.getState().noteBackup(now);
}
