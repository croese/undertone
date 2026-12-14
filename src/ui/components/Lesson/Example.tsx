/**
 * A notated example in a lesson: notes on a staff, optional labels under each note (`labels`) or between
 * neighbouring notes (`steps`, e.g. W and H), a caption, and a play button.
 *
 * <Example notes="C4 D4 E4 F4" steps="W|W|H" caption="…" />. Note syntax: notesText.ts.
 */
import { useServices } from '../../../app/useServices';
import { parseKeyId } from '../../../engine/key';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import type { StaffClef } from '../Staff/types';
import { LabelledStaff } from './LabelledStaff';
import { parseColumns, parseLabels } from './notesText';
import styles from './Lesson.module.css';

export interface ExampleProps {
  notes: string;
  clef?: StaffClef;
  /** A key id, e.g. "D-major" or "B♭-minor": shows its key signature. */
  keySig?: string;
  /** Under each note, "|"-separated. */
  labels?: string;
  /** Between neighbouring notes, "|"-separated. */
  steps?: string;
  caption?: string;
  /** How the play button plays it: one column at a time, or all at once. Default: by column. */
  play?: 'columns' | 'together' | 'none';
}

export function Example({
  notes,
  clef = 'treble',
  keySig,
  labels,
  steps,
  caption,
  play = 'columns',
}: ExampleProps) {
  const { audio } = useServices();
  const columns = parseColumns(notes);
  const spoken = columns.map((c) => c.map(formatPitch).join('–')).join(', ');

  const onPlay = () => {
    const midis = columns.map((c) => c.map(pitchToMidi));
    if (play === 'together') audio.playChord(midis.flat(), 1.5);
    else audio.playSteps(midis, 0.7);
  };

  return (
    <figure className={styles.example}>
      <LabelledStaff
        columns={columns}
        clef={clef}
        keySignature={keySig ? parseKeyId(keySig) : undefined}
        under={parseLabels(labels)}
        between={parseLabels(steps)}
        label={caption ? `${caption} (${spoken})` : spoken}
      />
      <figcaption className={styles.caption}>
        {play !== 'none' && (
          <Button onClick={onPlay} aria-label={`Play: ${caption ?? spoken}`}>
            ▶ Play
          </Button>
        )}{' '}
        {caption}
      </figcaption>
    </figure>
  );
}
