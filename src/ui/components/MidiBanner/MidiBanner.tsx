/** Banner shown when Web MIDI can't be used. The app stays fully usable without it. */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { useInputStore } from '../../../state/inputStore';
import { Button } from '../Button';
import styles from './MidiBanner.module.css';

export function MidiBanner() {
  const status = useInputStore((s) => s.midiStatus);
  const { midi } = useServices();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || (status !== 'unsupported' && status !== 'denied')) return null;

  return (
    <div className={styles.banner} role="status">
      <span aria-hidden="true">⚠️</span>
      <p className={styles.text}>
        {status === 'unsupported' ? (
          <>
            <strong>MIDI isn’t available in this browser</strong> (Safari has no Web MIDI). Use
            Chrome or Edge to connect a MIDI keyboard.
          </>
        ) : (
          <>
            <strong>MIDI access was blocked.</strong> Allow MIDI for this site in the browser’s site
            settings, then retry.
          </>
        )}{' '}
        Everything still works with the on-screen piano and your computer keyboard.
      </p>
      {status === 'denied' ? (
        <Button
          onClick={() => {
            void midi.init();
          }}
        >
          Retry
        </Button>
      ) : null}
      <Button
        aria-label="Dismiss MIDI notice"
        onClick={() => {
          setDismissed(true);
        }}
      >
        ✕
      </Button>
    </div>
  );
}
