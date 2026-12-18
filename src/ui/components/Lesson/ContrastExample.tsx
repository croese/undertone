/**
 * Lesson widget, ch. 15 (M8c): an original tune played as sections that differ in the elements of music
 * (`exercises/contrast.ts`), with the element comparison view: a table of the elements, a column a section, the
 * values that change from the section before marked. Sections are written "Name: settings; Name: settings", the
 * settings as `parseSettings` reads them; a section starts from the one before it.
 *
 * <ContrastExample tune="evening-a" sections="A: soft; B: minor, loud" keyName="F major" />
 * <ContrastExample tune="harbor-a" sections="Verse 1: thin, soft; Chorus: high, loud" quiz />
 */
import { useMemo, useState } from 'react';
import {
  changedElements,
  contrastPlayback,
  contrastTune,
  ELEMENT_NAMES,
  ELEMENTS,
  parseSections,
  valueWords,
} from '../../../exercises/contrast';
import { keyOf } from '../../../exercises/motives';
import { Button } from '../Button';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import styles from './Lesson.module.css';

export interface ContrastExampleProps {
  tune: string;
  sections: string;
  keyName?: string;
  /** Hide the comparison until asked ("Your turn"). */
  quiz?: boolean;
  caption?: string;
}

export function ContrastExample({
  tune: tuneId,
  sections: text,
  keyName = 'C major',
  quiz = false,
  caption,
}: ContrastExampleProps) {
  const [shown, setShown] = useState(!quiz);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const tune = useMemo(() => contrastTune(tuneId, k), [tuneId, k]);
  const sections = useMemo(() => parseSections(text), [text]);
  const { notes, timeline } = useMemo(
    () => contrastPlayback(tune, sections, { reveal: shown }),
    [tune, sections, shown],
  );
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const playing = beat !== null;
  const changed = sections.map((s, i) => {
    const before = sections[i - 1];
    return before ? changedElements(before.settings, s.settings) : [];
  });
  const playSection = (i: number) => {
    const span = timeline.rows[0]?.spans[i];
    if (!span) return;
    play(notes, {
      from: span.start * timeline.secondsPerBeat,
      to: span.end * timeline.secondsPerBeat,
    });
  };
  return (
    <figure className={styles.example}>
      <FormTimeline
        timeline={timeline}
        beat={beat}
        onSelect={playSection}
        label={caption ?? 'Sections'}
      />
      <p>
        {playing ? (
          <Button onClick={stop}>■ Stop</Button>
        ) : (
          <Button
            onClick={() => {
              play(notes);
            }}
          >
            ▶ Play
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
              Show what changes
            </Button>
          </>
        )}
      </p>
      {shown && (
        <div className={styles.tableWrap}>
          <table className={styles.compare}>
            <caption className={styles.caption}>
              The elements in each section; what changes is marked.
            </caption>
            <thead>
              <tr>
                <th scope="col">Element</th>
                {sections.map((s, i) => (
                  <th key={`${s.name}-${String(i)}`} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ELEMENTS.map((e) => (
                <tr key={e}>
                  <th scope="row">{ELEMENT_NAMES[e]}</th>
                  {sections.map((s, i) => {
                    const isNew = changed[i]?.includes(e) ?? false;
                    return (
                      <td key={`${s.name}-${String(i)}`} className={isNew ? styles.changed : ''}>
                        {valueWords(e, s.settings, k)}
                        {isNew && <span className={styles.srOnly}> (changed)</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
