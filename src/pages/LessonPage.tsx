/**
 * One lesson (PLAN §8 "How to write each lesson", step 3): the lesson text (MDX: core idea, deeper dives,
 * widgets), the try-it drill, the drills to practise next, and further reading. Lessons stand alone, so the
 * book section is optional reading, listed first under Further reading rather than above the lesson.
 * Opening it marks it started; finishing the try-it marks it done.
 */
import { Suspense, use, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { chapterByNumber, type Lesson, lessonById, neighbours } from '../content/curriculum';
import { type LessonModule, loadLesson } from '../content/lessonContent';
import { READING, SOURCES } from '../content/reading';
import { DRILLS } from '../exercises/drills';
import { MASTERY_LABEL } from '../srs/mastery';
import { useLessonStore } from '../state/lessonStore';
import { usePlacementStore } from '../state/placementStore';
import { useProgressStore } from '../state/progressStore';
import {
  drillLevels,
  drillsOfLesson,
  LESSON_STATUS_LABEL,
  lessonStatus,
} from '../ui/components/Course/courseProgress';
import { LESSON_COMPONENTS } from '../ui/components/Lesson/lessonComponents';
import { TryIt } from '../ui/components/Lesson/TryIt';
import styles from './LessonPage.module.css';
import page from './Page.module.css';

export function LessonPage() {
  const { id = '' } = useParams();
  const lesson = lessonById(id);
  if (!lesson) {
    return (
      <>
        <h1>Lesson not found</h1>
        <p>
          There’s no lesson called “{id}”. <Link to="/course">See the course</Link>.
        </p>
      </>
    );
  }
  return <LessonView key={lesson.id} lesson={lesson} />;
}

/** The MDX text, once loaded (suspends until then). */
function LessonText({ text }: { text: Promise<LessonModule> }) {
  const { default: Text } = use(text);
  return <Text components={LESSON_COMPONENTS} />;
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const markOpened = useLessonStore((s) => s.markOpened);
  const opened = useLessonStore((s) => s.opened);
  const records = useProgressStore((s) => s.lessonRecords);
  const items = useProgressStore((s) => s.items);
  const placed = usePlacementStore((s) => s.placed);
  const chapter = chapterByNumber(lesson.chapter);
  const status = lessonStatus(lesson.id, opened, records, placed);
  const drills = drillsOfLesson(lesson, DRILLS);
  const levels = drillLevels(drills, items);
  const { previous, next } = neighbours(lesson.id);
  const text = loadLesson(lesson);

  useEffect(() => {
    markOpened(lesson.id);
  }, [lesson.id, markOpened]);

  return (
    <article>
      <p className={page.muted}>
        <Link to="/course">Course</Link> · Chapter {lesson.chapter}
        {chapter ? `: ${chapter.title}` : ''}
      </p>
      <h1>{lesson.title}</h1>
      <div className={styles.meta}>
        <span className={styles.status} data-status={status}>
          {LESSON_STATUS_LABEL[status]}
        </span>
      </div>

      <div className={styles.prose}>
        {text ? (
          <Suspense fallback={<p className={page.muted}>Loading the lesson…</p>}>
            <LessonText text={text} />
          </Suspense>
        ) : (
          <p>This lesson’s text isn’t written yet.</p>
        )}
      </div>

      <TryIt lesson={lesson} done={status === 'done'} />

      {drills.length > 0 && (
        <section aria-labelledby="practise-h">
          <h2 id="practise-h">Practise</h2>
          <ul className={page.list}>
            {drills.map((d) => {
              const level = levels.get(d.id) ?? 'new';
              return (
                <li key={d.id}>
                  <Link to={`/drills/${d.id}`}>{d.title}</Link>{' '}
                  <span className={styles.status} data-level={level}>
                    {MASTERY_LABEL[level]}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="reading-h">
        <h2 id="reading-h">Further reading</h2>
        <p className={page.muted}>
          {lesson.sections.length === 0
            ? 'Optional: this lesson is an extra, not from the book. These pages explain the chords it uses.'
            : 'Optional: this lesson covers everything in its book section. The book adds examples from real music; the other books explain the same ideas in their own way.'}
        </p>
        <ul className={styles.reading}>
          {lesson.sections.map((s) => (
            <li key={s.number}>
              <a href={s.url} target="_blank" rel="noreferrer">
                §{s.number} {s.title}
              </a>{' '}
              <span className={page.muted}>in {SOURCES.hutchinson.name}</span>
            </li>
          ))}
          {READING[lesson.reading].map((r) => (
            <li key={r.url}>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>{' '}
              <span className={page.muted}>
                in {SOURCES[r.source].name} ({SOURCES[r.source].license})
              </span>
            </li>
          ))}
        </ul>
      </section>

      <nav className={styles.pager} aria-label="Lessons">
        {previous ? <Link to={`/course/${previous.id}`}>← {previous.title}</Link> : <span />}
        {next ? <Link to={`/course/${next.id}`}>{next.title} →</Link> : <span />}
      </nav>
    </article>
  );
}
