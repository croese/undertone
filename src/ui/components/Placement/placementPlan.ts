/**
 * The placement test (M4b; PLAN §6, DECISIONS "M4b decisions"): an adaptive check, chapter by chapter in
 * course order, of each lesson's core skill.
 *
 * - Each lesson gets up to two one-question checks (one in chapters 4, 9 and 16–23): a **read** question, then a **hear** question when one of
 *   its drills has a hear mode (otherwise a second read question, from another of its drills if there is
 *   one). The lesson's try-it drill and level come first. A lesson whose drills only write and play (the
 *   major scale) gets one write question. Drills answered by tapping or writing a rhythm
 *   (`generator.placement === false`) aren't asked.
 * - A lesson passes with every answer right. After a wrong answer its remaining question is skipped.
 * - In chapters 12, 14, 15, 24, 25 and 31–35 only the first lesson asks; the chapter's other lessons pass or fail with it.
 * - The test stops after the first chapter where fewer than half the lessons pass.
 *
 * `placementPlan` builds the questions; `placementProgress` replays the answers so far into "what's next"
 * or the final result. Both are pure, so the page only keeps a list of right/wrong answers.
 */
import type { Lesson } from '../../../content/curriculum';
import type { Drill } from '../../../exercises/framework/drill';
import type { Mode } from '../../../exercises/framework/types';
import type { SrsItemKey } from '../../../srs/items';
import { drillsOfLesson } from '../Course/courseProgress';

export interface PlacementQuestion extends SrsItemKey {
  lessonId: string;
}

export interface PlacementLesson {
  lesson: Lesson;
  questions: PlacementQuestion[];
}

export interface PlacementChapter {
  chapter: number;
  lessons: PlacementLesson[];
}

function questionsFor(lesson: Lesson, drills: readonly Drill[], max: number): PlacementQuestion[] {
  const tryDrill = drills.find((d) => d.id === lesson.tryIt.drill);
  // The try-it drill first, then the lesson's other drills. Tapping and writing drills are left out.
  const candidates = [
    ...(tryDrill ? [tryDrill] : []),
    ...drillsOfLesson(lesson, drills).filter((d) => d !== tryDrill),
  ].filter((d) => d.generator.placement !== false);
  const tierOf = (d: Drill) => (d === tryDrill ? lesson.tryIt.tier : 0);
  const ask = (d: Drill, mode: Mode): PlacementQuestion => ({
    lessonId: lesson.id,
    drillId: d.id,
    tier: tierOf(d),
    mode,
  });
  const reader = candidates.find((d) => d.modes.includes('read'));
  const hearer = candidates.find((d) => d.modes.includes('hear'));
  const out: PlacementQuestion[] = [];
  if (reader) out.push(ask(reader, 'read'));
  if (hearer) out.push(ask(hearer, 'hear'));
  else if (reader) {
    const second = candidates.find((d) => d !== reader && d.modes.includes('read')) ?? reader;
    out.push(ask(second, 'read'));
  }
  // Lessons whose drills only write and play (the major scale): one write question.
  const writer = candidates.find((d) => d.modes.includes('write'));
  if (out.length === 0 && writer) out.push(ask(writer, 'write'));
  return out.slice(0, max);
}

/**
 * Chapters with one question per lesson: chapter 4 (M5b, DECISIONS.md "M5b decisions"), whose six lessons at
 * two each would have passed the 60-question budget, and the harmony chapters 9 and 16–18 (M6a decisions:
 * one each, with the budget raised to 80), 19–21 (M6b decisions: the budget raised to 105), 22–23 (M6c) and
 * the voice-leading chapters 26–27 (M7 decisions: the budget raised to 120), 28–29 (M7b decisions: 135),
 * counterpoint, chapter 30 (M7c), the melody chapters 10–11 (M8 decisions: about 165 by the end of M8), 14–15 (M8c) and 24–25 (M8d).
 */
const ONE_QUESTION = new Set([
  4, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32,
  33, 34, 35,
]);

/**
 * Chapters with one question in all (M8 decisions): chapter 12, pop forms, mostly listening, and (M8c) chapters 14,
 * accompaniment patterns, and 15, contrast between sections, and (M8d) 24 and 25, the binary–ternary and the
 * sonata–rondo forms, and (M9) 31, jazz, 32, impressionism, 33, set theory, 34, serialism, and 35, minimalism, whose lessons share a few drills. Its first lesson
 * asks it (but see `ASKS_FOR`); the others have none and are placed with the first. One question is too little to judge where to
 * stop, so a wrong answer fails the chapter's lessons but the test goes on (PR 21 review).
 */
const ONE_PER_CHAPTER = new Set([12, 14, 15, 24, 25, 31, 32, 33, 34, 35]);

/**
 * Where the first lesson's own question is too easy to speak for the chapter, the lesson whose question it asks: in
 * ch. 33 (M9c) the first lesson only turns notes into numbers, while a prime form takes most of the chapter; in ch. 34
 * (M9d) it's a five-note series, not a row's form with its number.
 */
const ASKS_FOR: Partial<Record<number, string>> = {
  33: 'prime-form',
  34: 'determining-row-forms',
};

/** The lesson, with the try-it of the lesson it asks for. */
function asking(lesson: Lesson, lessons: readonly Lesson[]): Lesson {
  const other = lessons.find((l) => l.id === ASKS_FOR[lesson.chapter]);
  return other ? { ...lesson, tryIt: other.tryIt } : lesson;
}

/** Chapters in course order, each with its lessons' questions. Lessons with no questions are left out. */
export function placementPlan(
  lessons: readonly Lesson[],
  drills: readonly Drill[],
): PlacementChapter[] {
  const chapters = [...new Set(lessons.map((l) => l.chapter))].sort((a, b) => a - b);
  return chapters
    .map((chapter) => ({
      chapter,
      lessons: lessons
        .filter((l) => l.chapter === chapter)
        .map((lesson, i) => ({
          lesson,
          questions:
            ONE_PER_CHAPTER.has(chapter) && i > 0
              ? []
              : questionsFor(asking(lesson, lessons), drills, ONE_QUESTION.has(chapter) ? 1 : 2),
        }))
        .filter((l) => l.questions.length > 0 || ONE_PER_CHAPTER.has(chapter)),
    }))
    .filter((c) => c.lessons.length > 0);
}

export type PlacementProgress =
  | {
      kind: 'question';
      question: PlacementQuestion;
      chapter: number;
      /** 1-based counts for the progress line. */
      chapterNumber: number;
      chapterCount: number;
      placed: string[];
    }
  | {
      kind: 'done';
      placed: string[];
      /** The chapter where the test stopped, or null if it went through every chapter. */
      stoppedAt: number | null;
    };

/** Replay the answers so far (true = right) through the plan. */
export function placementProgress(
  plan: readonly PlacementChapter[],
  answers: readonly boolean[],
): PlacementProgress {
  let i = 0;
  const placed: string[] = [];
  for (const [index, { chapter, lessons }] of plan.entries()) {
    let passed = 0;
    // In a one-question chapter, the lessons with no question go with the one that has it.
    let asked = true;
    for (const { lesson, questions } of lessons) {
      let ok: boolean = questions.length > 0 ? true : asked;
      for (const question of questions) {
        if (!ok) break;
        const answer = answers[i];
        if (answer === undefined) {
          return {
            kind: 'question',
            question,
            chapter,
            chapterNumber: index + 1,
            chapterCount: plan.length,
            placed,
          };
        }
        ok = answer;
        i++;
      }
      if (questions.length > 0) asked = ok;
      if (ok) {
        passed++;
        placed.push(lesson.id);
      }
    }
    if (passed * 2 < lessons.length && !ONE_PER_CHAPTER.has(chapter))
      return { kind: 'done', placed, stoppedAt: chapter };
  }
  return { kind: 'done', placed, stoppedAt: null };
}

/** The drill tiers and modes to seed for the placed lessons: the ones answered right. */
export function placedKeys(
  plan: readonly PlacementChapter[],
  placed: readonly string[],
): SrsItemKey[] {
  const keys = new Map<string, SrsItemKey>();
  for (const { lessons } of plan) {
    for (const { lesson, questions } of lessons) {
      if (!placed.includes(lesson.id)) continue;
      for (const { drillId, tier, mode } of questions) {
        keys.set(`${drillId}/${String(tier)}/${mode}`, { drillId, tier, mode });
      }
    }
  }
  return [...keys.values()];
}
