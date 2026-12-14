/**
 * "Reset this drill" on a drill page (M4b): forget every level and mode of one drill, after a
 * confirmation. Shown only once the drill has some progress.
 */
import { useState } from 'react';
import { resetDrill } from '../../../state/clearProgress';
import { useProgressStore } from '../../../state/progressStore';
import { Button } from '../Button';
import styles from '../../../pages/Page.module.css';

export function ResetDrill({ drillId, title }: { drillId: string; title: string }) {
  const hasProgress = useProgressStore((s) =>
    [...s.items.values()].some((i) => i.drillId === drillId),
  );
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <p className={styles.muted} role="status">
        “{title}” was reset: it starts again from level 1.
      </p>
    );
  }
  if (!hasProgress) return null;
  if (!confirming) {
    return (
      <p>
        <Button
          onClick={() => {
            setConfirming(true);
          }}
        >
          Reset this drill…
        </Button>
      </p>
    );
  }
  return (
    <div className={styles.notice} role="group" aria-label="Confirm reset">
      <p>
        Forget your progress in “{title}”: every level and mode, its history and its mistakes? This
        can’t be undone.
      </p>
      <div className={styles.row}>
        <Button
          variant="primary"
          onClick={() => {
            void resetDrill(drillId)
              .then(() => useProgressStore.getState().load())
              .then(() => {
                setDone(true);
              });
          }}
        >
          Reset “{title}”
        </Button>
        <Button
          onClick={() => {
            setConfirming(false);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
