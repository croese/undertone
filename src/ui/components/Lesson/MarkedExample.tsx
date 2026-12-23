/**
 * Notes with performance markings in a lesson (engine/markings.ts): dynamics, articulation, repeats, pauses, tempo words
 * and octave signs, drawn on the staff and played as they say. Accidentals last until the bar line, as in a score.
 *
 * <MarkedExample notes="C5 D5 E5 F5" rhythm="q q q q" time="4/4" marks="0:p 0-3:cresc 3:f" caption="…" />
 * Without `time` there's no time signature and no bar lines. Rests need a pitch too, which is ignored.
 */
import { useMemo } from 'react';
import { useServices } from '../../../app/useServices';
import type { Clef } from '../../../engine/notation';
import { parseKeyId } from '../../../engine/key';
import { parseMarkings, performMarkings } from '../../../engine/markings';
import { pitchToMidi } from '../../../engine/pitch';
import { parseRhythm, parseTimeSignature, valueTicks } from '../../../engine/rhythm';
import { Button } from '../Button';
import type { StaffRhythm } from '../Staff/types';
import { LabelledStaff } from './LabelledStaff';
import { parseColumns, parseLabels } from './notesText';
import styles from './Lesson.module.css';

export interface MarkedExampleProps {
  notes: string;
  rhythm: string;
  time?: string;
  marks?: string;
  clef?: Clef;
  /** A key id, e.g. "D-major": shows its key signature, and leaves its sharps or flats off the notes. */
  keySig?: string;
  labels?: string;
  caption: string;
  /** Quarter notes a minute. */
  bpm?: number;
}

export function MarkedExample({
  notes,
  rhythm,
  time,
  marks = '',
  clef = 'treble',
  keySig,
  labels,
  caption,
  bpm = 100,
}: MarkedExampleProps) {
  const { audio } = useServices();
  const events = useMemo(() => parseRhythm(rhythm), [rhythm]);
  const columns = useMemo(() => parseColumns(notes), [notes]);
  const staffRhythm = useMemo<StaffRhythm>(
    () => ({
      ...(time ? { timeSignature: parseTimeSignature(time) } : {}),
      ...(marks ? { markings: marks } : {}),
      carryAccidentals: true,
    }),
    [time, marks],
  );
  const onPlay = () => {
    audio.playTimed(
      performMarkings(
        events,
        columns.map((c) => c.map(pitchToMidi)),
        parseMarkings(marks),
        60 / bpm / valueTicks('q'),
      ),
    );
  };
  return (
    <figure className={styles.example}>
      <LabelledStaff
        columns={columns}
        durations={events}
        rhythm={staffRhythm}
        clef={clef}
        keySignature={keySig ? parseKeyId(keySig) : undefined}
        under={parseLabels(labels)}
        label={caption}
        width={Math.max(240, 120 + events.length * 46 + (keySig ? 40 : 0))}
      />
      <figcaption className={styles.caption}>
        <Button onClick={onPlay} aria-label={`Play: ${caption}`}>
          ▶ Play
        </Button>{' '}
        {caption}
      </figcaption>
    </figure>
  );
}
