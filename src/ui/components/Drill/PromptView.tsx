/**
 * A question's prompt: the instruction, a staff (if any) and a "Play again" button for sounds. With a
 * key-setting cadence (functional ear training), "Without the cadence" plays just the question.
 * "MIDI" saves the question (as it sounds, or as written) as a .mid file.
 */
import type { Prompt } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { MidiExport } from '../MidiExport/MidiExport';
import { Staff } from '../Staff/Staff';
import { StepGrid } from '../StepGrid/StepGrid';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayhead } from '../Timeline/usePlayback';
import { exportNotes } from './exportNotes';
import { staffWidth } from './playRange';
import styles from './Drill.module.css';

export function PromptView({
  prompt,
  title,
  onPlay,
  playedAt = null,
}: {
  prompt: Prompt;
  /** When the prompt's timed sound started playing (performance ms): its timeline follows it (M8b). */
  playedAt?: number | null;
  /** Names the MIDI export, e.g. the drill's title. Never the answer. */
  title: string;
  /** Play the prompt's sound: with its cadence unless `withContext` is false. */
  onPlay: (withContext: boolean) => void;
}) {
  const notes = exportNotes(prompt.audio, prompt.context, prompt.staff, prompt.timed);
  const hasSound = (prompt.audio ?? prompt.timed) !== undefined;
  /** A cadence and nothing else: the question is what comes next (e.g. find a degree). */
  const cadenceOnly = !prompt.timed && prompt.audio?.length === 0;
  const beat = usePlayhead(prompt.timeline, playedAt);
  return (
    <div className={styles.prompt}>
      <h2 className={styles.promptText}>{prompt.text}</h2>
      {prompt.staff && (
        <div className={prompt.staff.lines ? `${styles.staff} ${styles.wide}` : styles.staff}>
          <Staff
            clef={prompt.staff.clef}
            keySignature={prompt.staff.keySignature}
            columns={prompt.staff.columns}
            lines={prompt.staff.lines}
            {...(prompt.staff.barsPerSystem ? { barsPerSystem: prompt.staff.barsPerSystem } : {})}
            rhythm={prompt.staff.rhythm}
            width={staffWidth(prompt.staff, 320)}
            label="Question"
          />
        </div>
      )}
      {prompt.grid && <StepGrid grid={prompt.grid} beat={beat} label="The pattern, step by step" />}
      {prompt.timeline && (
        <div className={styles.wide}>
          <FormTimeline timeline={prompt.timeline} beat={beat} label="Question" />
        </div>
      )}
      {(hasSound || notes) && (
        <div className={styles.row}>
          {hasSound && (
            <Button
              onClick={() => {
                onPlay(true);
              }}
              aria-label={cadenceOnly ? 'Play the cadence again' : 'Play the sound again'}
            >
              {cadenceOnly ? '▶ Hear the cadence again' : '▶ Play again'}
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
