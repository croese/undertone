/**
 * Settings → Clear progress (M4b): delete all progress, optionally the settings too, after a confirmation
 * that offers to download a backup first. The work is in state/clearProgress.ts.
 */
import { useId, useState } from 'react';
import { clearProgress, resetStoresAfterClear } from '../../../state/clearProgress';
import { Button } from '../Button';
import styles from '../../../pages/Page.module.css';
import { downloadBackup } from './downloadBackup';

type Status = { ok: boolean; text: string } | null;

export function ClearProgressSection() {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [keepSettings, setKeepSettings] = useState(true);
  const [busy, setBusy] = useState(false);
  const [backedUp, setBackedUp] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const clear = async () => {
    setBusy(true);
    try {
      await clearProgress({ keepSettings });
      await resetStoresAfterClear({ keepSettings });
      setStatus({
        ok: true,
        text: keepSettings
          ? 'Progress cleared. Your settings are as they were.'
          : 'Progress and settings cleared.',
      });
      setConfirming(false);
    } catch {
      setStatus({ ok: false, text: 'Clearing failed. Nothing was changed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Clear progress</h2>
      <p className={styles.muted}>
        Start again: delete your review schedule, history, mistakes, lessons and placement results.
        Custom practice sets stay. To reset just one drill, use “Reset this drill” on its page.
      </p>
      {!confirming ? (
        <Button
          onClick={() => {
            setConfirming(true);
            setBackedUp(false);
            setStatus(null);
          }}
        >
          Clear progress…
        </Button>
      ) : (
        <div className={styles.notice} role="group" aria-label="Confirm clearing progress">
          <p>
            <strong>This can’t be undone.</strong> Download a backup first if you might want your
            progress back.
          </p>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={keepSettings}
              onChange={(e) => {
                setKeepSettings(e.target.checked);
              }}
            />
            Keep my settings (MIDI device, sound, theme…)
          </label>
          <div className={styles.row}>
            <Button
              disabled={busy}
              onClick={() => {
                void downloadBackup().then(() => {
                  setBackedUp(true);
                });
              }}
            >
              {backedUp ? 'Backup downloaded ✓' : 'Download a backup first'}
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                void clear();
              }}
            >
              {keepSettings ? 'Clear my progress' : 'Clear progress and settings'}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                setConfirming(false);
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
