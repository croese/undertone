/**
 * Settings → Backup (M4): download all progress as a JSON file, and restore one, replacing or merging
 * with what's here. The work is in state/backup.ts; this is the form around it.
 */
import { useId, useState } from 'react';
import {
  BackupError,
  backupFileName,
  type BackupFile,
  describeBackup,
  exportBackup,
  parseBackup,
  reloadStores,
  restoreBackup,
  type RestoreMode,
} from '../../../state/backup';
import { useBackupStore } from '../../../state/backupStore';
import { Button } from '../Button';
import { downloadFile } from '../MidiExport/downloadFile';
import styles from '../../../pages/Page.module.css';
import { formatBackupDate } from './formatBackupDate';

type Status = { ok: boolean; text: string } | null;

export function BackupSection() {
  const lastBackupAt = useBackupStore((s) => s.lastBackupAt);
  const noteBackup = useBackupStore((s) => s.noteBackup);
  const id = useId();
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const download = async () => {
    const now = Date.now();
    const file = await exportBackup(undefined, now);
    downloadFile(
      new TextEncoder().encode(JSON.stringify(file)),
      backupFileName(now),
      'application/json',
    );
    noteBackup(now);
    setStatus({ ok: true, text: 'Backup downloaded.' });
  };

  const choose = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    setPending(null);
    try {
      setPending(parseBackup(await chosen.text()));
      setStatus(null);
    } catch (e) {
      setStatus({
        ok: false,
        text: e instanceof BackupError ? e.message : 'That file couldn’t be read.',
      });
    }
  };

  const restore = async (file: BackupFile) => {
    setBusy(true);
    try {
      await restoreBackup(file, mode);
      await reloadStores();
      noteBackup(file.exportedAt);
      setStatus({
        ok: true,
        text:
          mode === 'replace'
            ? 'Restored: your progress is now the backup’s.'
            : 'Restored: the backup is merged with your progress.',
      });
      setPending(null);
    } catch {
      setStatus({ ok: false, text: 'Restoring failed. Nothing was changed.' });
    } finally {
      setBusy(false);
    }
  };

  const summary = pending ? describeBackup(pending) : null;

  return (
    <section id="backup" className={styles.card} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Backup</h2>
      <p className={styles.muted}>
        Save your progress as a file, to keep it safe or move it to another browser.{' '}
        {lastBackupAt === null
          ? 'No backup made yet.'
          : `Last backup: ${formatBackupDate(lastBackupAt)}.`}
      </p>
      <div className={styles.row}>
        <Button
          variant="primary"
          onClick={() => {
            void download();
          }}
        >
          Download backup
        </Button>
        <label className={styles.fileButton}>
          Restore from a file…
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void choose(e.currentTarget);
            }}
          />
        </label>
      </div>
      {pending && summary && (
        <div className={styles.notice} role="group" aria-label="Restore backup">
          <p>
            Backup from {formatBackupDate(pending.exportedAt)}: {summary.sessions} session
            {summary.sessions === 1 ? '' : 's'}, {summary.items} drill level
            {summary.items === 1 ? '' : 's'}.
          </p>
          <fieldset className={styles.fieldset}>
            <legend>How to restore it</legend>
            <label className={styles.check}>
              <input
                type="radio"
                name={`${id}-mode`}
                checked={mode === 'merge'}
                onChange={() => {
                  setMode('merge');
                }}
              />
              Merge with my progress here (keeps both; the most recent review of each drill wins)
            </label>
            <label className={styles.check}>
              <input
                type="radio"
                name={`${id}-mode`}
                checked={mode === 'replace'}
                onChange={() => {
                  setMode('replace');
                }}
              />
              Replace everything here with the backup (settings too)
            </label>
          </fieldset>
          <div className={styles.row}>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                void restore(pending);
              }}
            >
              {mode === 'replace' ? 'Replace my progress' : 'Merge backup'}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setPending(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      {status && (
        <p className={status.ok ? styles.ok : styles.bad} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}
