/**
 * Lesson widget, ch. 12 (M8b): an original song sketch in one of the pop forms (`exercises/popSketch.ts`): a
 * timeline of its sections, a chord chart bar by bar, and the melody of one section on a staff. It plays with
 * the timeline following; click a section to hear only that one and see its melody. Each section says whether
 * it's open or closed (book §12.5), and the sketch's form is explained from its chords.
 *
 * <PopSketch form="aaba" keyName="F major" />
 * <PopSketch sketch="low-down-blues+quick low-down-blues" keyName="G major" />
 */
import { useMemo, useState } from 'react';
import { formatKey } from '../../../engine/key';
import { explainOpenClosed, explainPopForm, type PopForm } from '../../../engine/popForm';
import { spanAt } from '../../../engine/timeline';
import { keyOf } from '../../../exercises/motives';
import {
  BEAT_SECONDS,
  buildSketch,
  SKETCHES,
  sectionLine,
  sketchSound,
  sketchTimeline,
} from '../../../exercises/popSketch';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import styles from './Lesson.module.css';

export interface PopSketchProps {
  /** One of the drill's sketches for this form (the first). */
  form?: PopForm;
  /** Or the sections by id, as `buildSketch` reads them. */
  sketch?: string;
  keyName?: string;
  /** Number the sections instead of naming them (and say the form only when asked). */
  quiz?: boolean;
  caption?: string;
}

export function PopSketch({
  form,
  sketch: ids,
  keyName = 'C major',
  quiz = false,
  caption,
}: PopSketchProps) {
  const [shown, setShown] = useState(!quiz);
  const [selected, setSelected] = useState(0);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const text = ids ?? (form ? SKETCHES[form][0] : undefined);
  if (!text) throw new Error('PopSketch needs a form or a sketch');
  const sketch = useMemo(() => buildSketch(text, k), [text, k]);
  const timeline = useMemo(() => sketchTimeline(sketch, { names: shown }), [sketch, shown]);
  const sound = useMemo(() => sketchSound(sketch), [sketch]);
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const playing = beat !== null;
  const sectionsRow = timeline.rows[0];
  const now = beat !== null && sectionsRow ? spanAt(sectionsRow, beat) : -1;
  const current = now >= 0 ? now : selected;
  const section = sketch.sections[current];

  const lines = useMemo(
    () => (section ? [sectionLine(section, sketch.key, shown ? section.name : 'Melody')] : []),
    [section, sketch.key, shown],
  );

  const playSection = (i: number) => {
    const s = sketch.sections[i];
    if (!s) return;
    setSelected(i);
    play(sound, {
      from: s.start * BEAT_SECONDS,
      to: (s.start + s.bars.length * 4) * BEAT_SECONDS,
    });
  };
  const label = `${caption ?? `A song sketch in ${formatKey(k)}`}${shown ? '' : ' (sections numbered)'}`;
  return (
    <figure className={styles.example}>
      <FormTimeline
        timeline={timeline}
        beat={beat}
        onSelect={playSection}
        marked={[current]}
        label={label}
      />
      <p>
        {playing ? (
          <Button onClick={stop}>■ Stop</Button>
        ) : (
          <Button
            onClick={() => {
              play(sound);
            }}
          >
            ▶ Play the song
          </Button>
        )}
        {!shown && (
          <>
            {' '}
            <Button
              onClick={() => {
                setShown(true);
              }}
            >
              Show the form
            </Button>
          </>
        )}
      </p>
      {section && (
        <>
          <div className={styles.staffWrap}>
            <Staff
              clef="treble"
              keySignature={sketch.key}
              columns={[]}
              lines={lines}
              barsPerSystem={4}
              label={`The melody of ${shown ? section.name : `section ${String(current + 1)}`}, with its chords`}
            />
          </div>
          <p className={styles.caption}>
            {shown ? `${section.name}: ` : ''}
            {explainOpenClosed(section, sketch.key)}
          </p>
        </>
      )}
      {shown && <p className={styles.caption}>{explainPopForm(sketch.sections)}</p>}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
