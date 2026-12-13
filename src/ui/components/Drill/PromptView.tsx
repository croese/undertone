/** A question's prompt: the instruction, a staff (if any) and a "Play again" button for sounds. */
import type { Prompt } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Drill.module.css';

export function PromptView({ prompt, onPlay }: { prompt: Prompt; onPlay: () => void }) {
  return (
    <div className={styles.prompt}>
      <h2 className={styles.promptText}>{prompt.text}</h2>
      {prompt.staff && (
        <div className={styles.staff}>
          <Staff
            clef={prompt.staff.clef}
            keySignature={prompt.staff.keySignature}
            columns={prompt.staff.columns}
            width={320}
            label="Question"
          />
        </div>
      )}
      {prompt.audio && (
        <Button onClick={onPlay} aria-label="Play the sound again">
          ▶ Play again
        </Button>
      )}
    </div>
  );
}
