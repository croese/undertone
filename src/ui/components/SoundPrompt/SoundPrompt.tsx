/**
 * "Click anywhere to turn on sound." Shown in the piano dock when a MIDI note arrived but audio is
 * still locked: browsers only start audio from a click or key press, and MIDI input doesn't count.
 * Any click or key press on the page unlocks it; the button is the obvious target.
 */
import { useServices } from '../../../app/useServices';
import { useInputStore } from '../../../state/inputStore';
import { Button } from '../Button';
import styles from './SoundPrompt.module.css';

export function SoundPrompt() {
  const { audio } = useServices();
  const blocked = useInputStore((s) => s.soundBlocked);
  const status = useInputStore((s) => s.audioStatus);
  if (!blocked) return null;

  return (
    <div className={styles.prompt} role="status">
      <span aria-hidden="true">🔇</span>
      <span>
        {status === 'unavailable'
          ? 'Sound couldn’t start. Click anywhere to try again.'
          : 'Sound is off: click anywhere (or press any key) to turn it on.'}
      </span>
      <Button
        variant="primary"
        onClick={() => {
          void audio.unlock();
        }}
      >
        Turn on sound
      </Button>
    </div>
  );
}
