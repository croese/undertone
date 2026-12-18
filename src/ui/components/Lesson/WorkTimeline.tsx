/**
 * Lesson widget, ch. 24–25 (M8d): a named public-domain work's form as a timeline of bars (`content/forms.ts`):
 * its large sections, the themes and links inside them, and their keys, then the same as a table, with where the
 * bar numbers come from and a link to the score and recordings on IMSLP. Nothing of the music is transcribed, so
 * it has no sound: listen along with a recording.
 *
 * <WorkTimeline work="mozart-k310-i" />
 */
import { useMemo } from 'react';
import { namedWork } from '../../../content/forms';
import { workBars, workTimeline } from '../../../exercises/forms';
import { FormTimeline } from '../Timeline/FormTimeline';
import styles from './Lesson.module.css';

const ABBREVIATIONS: Record<string, string> = {
  P: 'primary theme',
  TR: 'transition',
  S: 'secondary theme',
  C: 'closing',
  RT: 'retransition',
};

export interface WorkTimelineProps {
  /** An id from `NAMED_WORKS`. */
  work: string;
  caption?: string;
}

export function WorkTimeline({ work: id, caption }: WorkTimelineProps) {
  const work = namedWork(id);
  if (!work) throw new Error(`No named work "${id}"`);
  const timeline = useMemo(() => workTimeline(work.sections), [work]);
  // The abbreviations in the boxes, spelled out: "P primary theme · TR transition".
  const tokens = new Set(work.sections.flatMap((s) => s.short?.split(/[ ,]+/) ?? []));
  const closing = work.sections.some((s) => /closing/i.test(s.label));
  const legend = Object.entries(ABBREVIATIONS)
    .filter(([abbr]) => tokens.has(abbr) && (abbr !== 'C' || closing))
    .map(([abbr, words]) => `${abbr} ${words}`)
    .join(' · ');
  const label = `${work.composer}, ${work.title}: ${work.form.toLowerCase()}, bar by bar`;
  return (
    <figure className={styles.example}>
      <p>
        <strong>{work.composer}</strong>, {work.title}. <em>{work.form}</em>.
      </p>
      <FormTimeline timeline={timeline} beat={null} label={label} />
      {legend && <p className={styles.caption}>{legend}</p>}
      <div className={styles.tableWrap}>
        <table className={styles.compare}>
          <thead>
            <tr>
              <th scope="col">Section</th>
              <th scope="col">Bars</th>
              <th scope="col">Key, and what happens</th>
            </tr>
          </thead>
          <tbody>
            {work.sections.map((s) => (
              <tr
                key={`${s.row}-${String(s.from)}-${s.label}`}
                className={s.row === 'themes' ? styles.inner : ''}
              >
                <th scope="row">{s.label}</th>
                <td>{workBars(s).replace(/^bars? /, '')}</td>
                <td>{[s.key, s.detail].filter(Boolean).join('; ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {work.note && <p className={styles.caption}>{work.note}</p>}
      <p className={styles.caption}>
        Bar numbers from{' '}
        <a href={work.source.url} target="_blank" rel="noreferrer">
          {work.source.name}
        </a>
        . Score and recordings:{' '}
        <a href={work.score} target="_blank" rel="noreferrer">
          IMSLP
        </a>
        .
      </p>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
