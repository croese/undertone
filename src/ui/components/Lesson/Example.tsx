/**
 * A notated example in a lesson: notes on a staff, optional labels under each note (`labels`) or between
 * neighbouring notes (`steps`, e.g. W and H), a caption, and a play button.
 *
 * <Example notes="C4 D4 E4 F4" steps="W|W|H" caption="…" />. Note syntax: notesText.ts.
 */
import { useServices } from '../../../app/useServices';
import { choraleSound } from '../../../engine/embellishment';
import { parseKeyId } from '../../../engine/key';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import type { StaffClef } from '../Staff/types';
import { LabelledStaff } from './LabelledStaff';
import { parseColumns, parseLabels, parseNcts, parseWrong } from './notesText';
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
  /** Four-part writing (M7): each column is bass, tenor, alto, soprano, drawn as a chorale. */
  satb?: boolean;
  /**
   * Notes to mark as mistakes in a four-part example, e.g. "2S 3S" (chord 2's and 3's soprano; voices S A T
   * B). The voice-leading test checks that the checker finds an error there.
   */
  wrong?: string;
}

export function Example({
  notes,
  clef,
  keySig,
  labels,
  steps,
  caption,
  play = 'columns',
  satb = false,
  wrong,
}: ExampleProps) {
  const { audio } = useServices();
  const columns = parseColumns(notes);
  const ncts = parseNcts(notes);
  const spoken = columns.map((c) => c.map(formatPitch).join('–')).join(', ');

  const onPlay = () => {
    const midis = columns.map((c) => c.map(pitchToMidi));
    if (play === 'together') audio.playChord(midis.flat(), 1.5);
    // With non-chord tones (M7b), each voice plays its own eighths.
    else if (ncts)
      audio.playTimed(
        choraleSound(
          columns.map((voices, i) => ({ voices, ncts: ncts[i] ?? [] })),
          0.8,
        ),
      );
    else audio.playSteps(midis, 0.7);
  };

  return (
    <figure className={styles.example}>
      <LabelledStaff
        columns={columns}
        clef={clef ?? (satb || wrong !== undefined ? 'grand' : 'treble')}
        keySignature={keySig ? parseKeyId(keySig) : undefined}
        under={parseLabels(labels)}
        between={parseLabels(steps)}
        label={caption ? `${caption} (${spoken})` : spoken}
        satb={satb || wrong !== undefined}
        ncts={ncts}
        {...(wrong ? { marks: parseWrong(wrong) } : {})}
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
