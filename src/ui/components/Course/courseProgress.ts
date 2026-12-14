/**
 * Course progress for the course map and lesson pages (M4): each lesson's status and each drill's mastery,
 * from the lesson store (opened), the saved try-it sessions (done) and the SRS items (srs/mastery.ts).
 */
import type { Lesson } from '../../../content/curriculum';
import type { Drill } from '../../../exercises/framework/drill';
import type { LessonRecord } from '../../../state/progressRepo';
import type { SrsItem } from '../../../srs/items';
import { drillMastery, type MasteryLevel } from '../../../srs/mastery';

export type LessonStatus = 'new' | 'started' | 'placed' | 'done';

/**
 * Done (try-it finished) beats placed (passed in the placement test), which beats started (opened).
 * Placed lessons count as done on the course map.
 */
export function lessonStatus(
  lessonId: string,
  opened: Readonly<Record<string, number>>,
  records: readonly LessonRecord[],
  placed: readonly string[] = [],
): LessonStatus {
  if (records.some((r) => r.lessonId === lessonId)) return 'done';
  if (placed.includes(lessonId)) return 'placed';
  return opened[lessonId] !== undefined ? 'started' : 'new';
}

export function countsAsDone(status: LessonStatus): boolean {
  return status === 'done' || status === 'placed';
}

export const LESSON_STATUS_LABEL: Record<LessonStatus, string> = {
  new: 'Not started',
  started: 'Started',
  placed: 'Placed out',
  done: 'Done',
};

/** The drills that belong to a lesson: those whose book section is one of the lesson's. */
export function drillsOfLesson(lesson: Lesson, drills: readonly Drill[]): Drill[] {
  const sections = new Set(lesson.sections.map((s) => s.number));
  return drills.filter((d) => sections.has(d.section));
}

export function drillLevels(
  drills: readonly Drill[],
  items: ReadonlyMap<string, SrsItem>,
): Map<string, MasteryLevel> {
  const all = [...items.values()];
  return new Map(drills.map((d) => [d.id, drillMastery(d.id, all).level]));
}
