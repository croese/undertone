/** Live list of input events (newest first): for checking a MIDI setup and debugging capture. */
import { useInputStore } from '../../../state/inputStore';
import { Button } from '../Button';
import { describeEvent } from './describeEvent';
import styles from './MidiMonitor.module.css';

const SOURCE_LABEL = { midi: 'MIDI', onscreen: 'Screen', qwerty: 'Keys' } as const;

export function MidiMonitor() {
  const log = useInputStore((s) => s.log);
  const clearLog = useInputStore((s) => s.clearLog);

  return (
    <div className={styles.monitor}>
      <div className={styles.header}>
        <h3 className={styles.title}>Input monitor</h3>
        <Button onClick={clearLog} disabled={log.length === 0}>
          Clear
        </Button>
      </div>
      {log.length === 0 ? (
        <p className={styles.empty}>Play something: MIDI, the piano below, or your keyboard.</p>
      ) : (
        <ol className={styles.list} aria-label="Recent input events, newest first">
          {log.map(({ id, event }) => (
            <li key={id} className={styles.row} data-type={event.type}>
              <span className={styles.source}>{SOURCE_LABEL[event.source]}</span>
              <span>{describeEvent(event)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
