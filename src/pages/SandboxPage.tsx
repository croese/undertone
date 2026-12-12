/**
 * Sandbox (M0): shows what the input layer captures. M1 turns this into the Live Namer
 * (chord symbols, Roman numerals, staff).
 */
import { useShallow } from 'zustand/react/shallow';
import { midiToSharpName } from '../engine/midi';
import { useInputStore } from '../state/inputStore';
import { useSettingsStore } from '../state/settingsStore';
import styles from './Page.module.css';

export function SandboxPage() {
  const { held, sounding, lastChord, lastSequence } = useInputStore(
    useShallow((s) => ({
      held: s.held,
      sounding: s.sounding,
      lastChord: s.lastChord,
      lastSequence: s.lastSequence,
    })),
  );
  const captureMode = useSettingsStore((s) => s.captureMode);

  const names = (notes: readonly number[] | null) =>
    notes && notes.length > 0 ? notes.map(midiToSharpName).join(' ') : '–';

  return (
    <>
      <h1>Sandbox</h1>
      <p className={styles.lead}>
        Play anything. M1 adds chord names, Roman numerals and the staff here.
      </p>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="now">
          <h2 id="now">Now</h2>
          <p className={styles.fieldLabel}>Held</p>
          <p className={styles.big} data-testid="held">
            {names(held)}
          </p>
          <p className={styles.fieldLabel}>Sounding (incl. sustain pedal)</p>
          <p className={styles.big}>{names(sounding)}</p>
        </section>
        <section className={styles.card} aria-labelledby="captured">
          <h2 id="captured">Captured</h2>
          <p className={styles.fieldLabel}>
            Last chord ({captureMode === 'release' ? 'on release' : 'on hold'}; change in Settings)
          </p>
          <p className={styles.big} data-testid="last-chord">
            {names(lastChord)}
          </p>
          <p className={styles.fieldLabel}>Last melody (ends after a short pause)</p>
          <p className={styles.big} data-testid="last-sequence">
            {names(lastSequence)}
          </p>
        </section>
      </div>
    </>
  );
}
