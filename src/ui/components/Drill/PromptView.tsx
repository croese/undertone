/**
 * A question's prompt: the instruction, a staff (if any) and a "Play again" button for sounds. With a
 * key-setting cadence (functional ear training), "Without the cadence" plays just the question.
 */
import type { Prompt } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Drill.module.css';

export function PromptView({
  prompt,
  onPlay,
}: {
  prompt: Prompt;
  /** Play the prompt's sound: with its cadence unless `withContext` is false. */
  onPlay: (withContext: boolean) => void;
}) {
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
        <div className={styles.row}>
          <Button
            onClick={() => {
              onPlay(true);
            }}
            aria-label={prompt.audio.length > 0 ? 'Play the sound again' : 'Play the cadence again'}
          >
            {prompt.audio.length > 0 ? '▶ Play again' : '▶ Hear the cadence again'}
          </Button>
          {prompt.context && prompt.audio.length > 0 && (
            <Button
              onClick={() => {
                onPlay(false);
              }}
            >
              ▶ Without the cadence
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
