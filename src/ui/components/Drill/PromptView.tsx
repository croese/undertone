/**
 * A question's prompt: the instruction, a staff (if any) and a "Play again" button for sounds. With a
 * key-setting cadence (functional ear training), "Without the cadence" plays just the question.
 * "MIDI" saves the question (as it sounds, or as written) as a .mid file.
 */
import type { Prompt } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { MidiExport } from '../MidiExport/MidiExport';
import { Staff } from '../Staff/Staff';
import { exportNotes } from './exportNotes';
import styles from './Drill.module.css';

export function PromptView({
  prompt,
  title,
  onPlay,
}: {
  prompt: Prompt;
  /** Names the MIDI export, e.g. the drill's title. Never the answer. */
  title: string;
  /** Play the prompt's sound: with its cadence unless `withContext` is false. */
  onPlay: (withContext: boolean) => void;
}) {
  const notes = exportNotes(prompt.audio, prompt.context, prompt.staff);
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
      {(prompt.audio ?? notes) && (
        <div className={styles.row}>
          {prompt.audio && (
            <Button
              onClick={() => {
                onPlay(true);
              }}
              aria-label={
                prompt.audio.length > 0 ? 'Play the sound again' : 'Play the cadence again'
              }
            >
              {prompt.audio.length > 0 ? '▶ Play again' : '▶ Hear the cadence again'}
            </Button>
          )}
          {prompt.context && prompt.audio && prompt.audio.length > 0 && (
            <Button
              onClick={() => {
                onPlay(false);
              }}
            >
              ▶ Without the cadence
            </Button>
          )}
          {notes && <MidiExport title={`${title}: question`} notes={() => notes} />}
        </div>
      )}
    </div>
  );
}
