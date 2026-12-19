/**
 * The course map (M4): the book's chapters in order. Chapters with lessons list them with their status
 * (not started / started / placed out / done) and the drills under each with their mastery (srs/mastery.ts); chapters
 * that have drills but no lessons yet list the drills; the rest say which milestone brings them.
 */
import { Link } from 'react-router';
import { type Chapter, CHAPTERS, lessonsOfChapter } from '../content/curriculum';
import { DRILLS } from '../exercises/drills';
import type { Drill } from '../exercises/framework/drill';
import { MASTERY_LABEL, type MasteryLevel, masteredShare } from '../srs/mastery';
import { useLessonStore } from '../state/lessonStore';
import { usePlacementStore } from '../state/placementStore';
import { useProgressStore } from '../state/progressStore';
import {
  countsAsDone,
  drillLevels,
  drillsOfLesson,
  LESSON_STATUS_LABEL,
  lessonStatus,
} from '../ui/components/Course/courseProgress';
import lesson from './LessonPage.module.css';
import styles from './Page.module.css';

const BOOK_URL = 'https://musictheory.pugetsound.edu/mt21c/MusicTheory.html';

function DrillList({ drills, levels }: { drills: Drill[]; levels: Map<string, MasteryLevel> }) {
  return (
    <ul className={styles.list}>
      {drills.map((d) => {
        const level = levels.get(d.id) ?? 'new';
        return (
          <li key={d.id}>
            <Link to={`/drills/${d.id}`}>{d.title}</Link>{' '}
            <span className={lesson.status} data-level={level}>
              {MASTERY_LABEL[level]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ChapterCard({ chapter, levels }: { chapter: Chapter; levels: Map<string, MasteryLevel> }) {
  const opened = useLessonStore((s) => s.opened);
  const records = useProgressStore((s) => s.lessonRecords);
  const placed = usePlacementStore((s) => s.placed);
  const lessons = lessonsOfChapter(chapter.number);
  const drills = DRILLS.filter((d) => d.chapter === chapter.number);
  const mastered = drills.filter((d) => levels.get(d.id) === 'mastered').length;
  const share = masteredShare(drills.map((d) => levels.get(d.id) ?? 'new'));
  const headingId = `ch-${String(chapter.number)}`;
  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>
        Chapter {chapter.number}: {chapter.title}
      </h2>
      <p className={styles.muted}>
        {drills.length > 0 && (
          <>
            {mastered} of {drills.length} drills mastered ({Math.round(share * 100)}%) ·{' '}
          </>
        )}
        <a href={chapter.bookUrl} target="_blank" rel="noreferrer">
          Chapter {chapter.number} in the book (optional)
        </a>
      </p>
      {lessons.length > 0 ? (
        <ol className={styles.list}>
          {lessons.map((l) => {
            const status = lessonStatus(l.id, opened, records, placed);
            const own = drillsOfLesson(l, drills);
            return (
              <li key={l.id}>
                <Link to={`/course/${l.id}`}>
                  {l.sections.map((s) => s.number).join('–') || 'Extra:'} {l.title}
                </Link>{' '}
                <span className={lesson.status} data-status={status}>
                  {LESSON_STATUS_LABEL[status]}
                </span>
                <div className={styles.muted}>{l.summary}</div>
                {own.length > 0 && <DrillList drills={own} levels={levels} />}
              </li>
            );
          })}
        </ol>
      ) : (
        <>
          <p>Lessons for this chapter are coming in {chapter.milestone}. Its drills are ready:</p>
          <DrillList drills={drills} levels={levels} />
        </>
      )}
    </section>
  );
}

export function CoursePage() {
  const items = useProgressStore((s) => s.items);
  const records = useProgressStore((s) => s.lessonRecords);
  const placed = usePlacementStore((s) => s.placed);
  const lastPlacement = usePlacementStore((s) => s.last);
  const levels = drillLevels(DRILLS, items);
  const allLessons = CHAPTERS.flatMap((c) => lessonsOfChapter(c.number));
  const doneCount = allLessons.filter((l) =>
    countsAsDone(lessonStatus(l.id, {}, records, placed)),
  ).length;
  const active = CHAPTERS.filter(
    (c) => lessonsOfChapter(c.number).length > 0 || DRILLS.some((d) => d.chapter === c.number),
  );
  const later = CHAPTERS.filter((c) => !active.includes(c));

  return (
    <>
      <h1>Course</h1>
      <p className={styles.lead}>
        The course follows{' '}
        <a href={BOOK_URL} target="_blank" rel="noreferrer">
          <em>Music Theory for the 21st-Century Classroom</em>
        </a>{' '}
        by Robert Hutchinson, one lesson per section. The lessons stand on their own: reading the
        book alongside is optional. {doneCount} of {allLessons.length} lessons done.
      </p>
      <p className={styles.muted}>
        Mastery comes from your review schedule: <strong>Learning</strong> while reviews are days
        apart, <strong>Familiar</strong> once they’re a week or more apart,{' '}
        <strong>Mastered</strong> once you’d very likely still know it in three weeks.
      </p>
      <p>
        {lastPlacement ? 'Want to check again? ' : 'Know some of this already? '}
        <Link to="/placement">Take the placement test</Link> to skip what you know.
      </p>
      {active.map((c) => (
        <ChapterCard key={c.number} chapter={c} levels={levels} />
      ))}
      {later.length > 0 && (
        <section className={styles.card} aria-labelledby="later-h">
          <h2 id="later-h">Later chapters</h2>
          <ul className={styles.list}>
            {later.map((c) => (
              <li key={c.number}>
                Chapter {c.number}: {c.title}{' '}
                <span className={styles.muted}>(coming in {c.milestone})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
