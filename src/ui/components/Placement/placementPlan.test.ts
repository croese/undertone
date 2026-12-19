import { drillsOfLesson } from '../Course/courseProgress';
import { LESSONS } from '../../../content/curriculum';
import { DRILLS } from '../../../exercises/drills';
import {
  type PlacementChapter,
  placedKeys,
  placementPlan,
  placementProgress,
} from './placementPlan';

const plan = placementPlan(LESSONS, DRILLS);
/** Without the extras, which the book doesn't have (M10). */
const BOOK_LESSONS = LESSONS.filter((l) => l.sections.length > 0);

/** Answer every question, right or wrong by lesson, until the test ends. */
function answerAll(p: readonly PlacementChapter[], right: (lessonId: string) => boolean) {
  const answers: boolean[] = [];
  for (let guard = 0; guard < 500; guard++) {
    const step = placementProgress(p, answers);
    if (step.kind === 'done') return step;
    answers.push(right(step.question.lessonId));
  }
  throw new Error('placement never finished');
}

/** Chapters with one question in all: pop forms (M8b), accompaniments and contrast (M8c), forms (M8d), jazz chords (M9a), set theory (M9c), serialism and minimalism (M9d). */
const ONE_IN_ALL = [12, 14, 15, 24, 25, 31, 32, 33, 34, 35];

describe('placementPlan', () => {
  it('covers every chapter with lessons, in course order', () => {
    expect(plan.map((c) => c.chapter)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
      27, 28, 29, 30, 31, 32, 33, 34, 35,
    ]);
    // Every lesson but the extras, which are dictation: the test leaves writing down by ear out (M10).
    expect(plan.flatMap((c) => c.lessons).map((l) => l.lesson.id)).toEqual(
      BOOK_LESSONS.map((l) => l.id),
    );
  });

  it('asks for a prime form in chapter 33, not just notes as numbers', () => {
    const [first] = plan.find((c) => c.chapter === 33)?.lessons ?? [];
    expect(first?.questions).toEqual([
      { lessonId: first?.lesson.id, drillId: 'sets.forms', tier: 3, mode: 'read' },
    ]);
  });

  it('asks for a row form with its number in chapter 34', () => {
    const [first] = plan.find((c) => c.chapter === 34)?.lessons ?? [];
    expect(first?.questions).toEqual([
      { lessonId: first?.lesson.id, drillId: 'rows.forms', tier: 2, mode: 'read' },
    ]);
  });

  it('asks one or two read/hear questions per lesson (write only where nothing else exists), from drills that have those modes', () => {
    for (const { chapter, lessons } of plan) {
      for (const [i, { lesson, questions }] of lessons.entries()) {
        // Chapters 12, 14, 15, 24 and 25 ask one question in all, on their first lesson.
        if (ONE_IN_ALL.includes(chapter) && i > 0) {
          expect(questions).toHaveLength(0);
          continue;
        }
        expect(questions.length).toBeGreaterThanOrEqual(1);
        expect(questions.length).toBeLessThanOrEqual(2);
        // Read first; hear only for a lesson with no read drill (note values: rhythms by ear; the
        // progressions of 9.3 and 9.6–9.8, which are only heard).
        const reads = [lesson.tryIt.drill, ...drillsOfLesson(lesson, DRILLS).map((d) => d.id)].some(
          (id) => DRILLS.find((d) => d.id === id)?.modes.includes('read'),
        );
        const first = reads ? ['read', 'write'] : ['hear', 'write'];
        expect(first).toContain(questions[0]?.mode);
        for (const q of questions) {
          const drill = DRILLS.find((d) => d.id === q.drillId);
          expect(drill?.modes, `${lesson.id}: ${q.drillId}`).toContain(q.mode);
          expect(drill?.tiers[q.tier]).toBeDefined();
        }
      }
    }
  });

  it('uses a hear question where the lesson has one', () => {
    const triads = plan
      .flatMap((c) => c.lessons)
      .find((l) => l.lesson.id === 'introduction-to-triads');
    expect(triads?.questions.map((q) => q.mode)).toEqual(['read', 'hear']);
  });

  it('asks one question per rhythm lesson, never a tapping or writing one (M5b)', () => {
    const rhythm = plan.find((c) => c.chapter === 4);
    expect(rhythm?.lessons).toHaveLength(6);
    for (const { questions } of rhythm?.lessons ?? []) {
      expect(questions).toHaveLength(1);
      const drill = DRILLS.find((d) => d.id === questions[0]?.drillId);
      expect(drill?.generator.placement).not.toBe(false);
    }
  });

  it('asks one question per lesson from chapter 9 on: melody, harmony, voice leading, counterpoint (M6a–M8a)', () => {
    for (const chapter of plan.filter((c) => c.chapter >= 9 && !ONE_IN_ALL.includes(c.chapter))) {
      for (const { questions } of chapter.lessons) expect(questions).toHaveLength(1);
    }
    for (const n of ONE_IN_ALL) {
      const chapter = plan.find((c) => c.chapter === n);
      expect(chapter?.lessons.flatMap((l) => l.questions)).toHaveLength(1);
    }
  });

  it('takes under twenty-five minutes, for someone who knows everything', () => {
    const questions = plan.flatMap((c) => c.lessons).flatMap((l) => l.questions).length;
    expect(questions).toBeGreaterThan(30);
    // At about 9 s a question (M8 decisions: about 165 by the end of M8).
    expect(questions).toBeLessThanOrEqual(165);
  });
});

describe('placementProgress', () => {
  it('places all of chapter 12 with its one question, or none of it, and goes on either way (M8b)', () => {
    const pop = plan.find((c) => c.chapter === 12);
    const ids = pop?.lessons.map((l) => l.lesson.id) ?? [];
    const right = answerAll(plan, () => true);
    for (const id of ids) expect(right.placed).toContain(id);
    // Wrong on chapter 12's question only.
    const wrong = answerAll(plan, (id) => id !== ids[0]);
    expect(wrong.stoppedAt).toBeNull();
    for (const id of ids) expect(wrong.placed).not.toContain(id);
    // The chapters after it are still asked and placed.
    const later = plan
      .filter((c) => c.chapter > 12)
      .flatMap((c) => c.lessons.map((l) => l.lesson.id));
    expect(later.length).toBeGreaterThan(0);
    for (const id of later) expect(wrong.placed).toContain(id);
  });

  it('goes through everything when every answer is right', () => {
    const result = answerAll(plan, () => true);
    expect(result).toEqual({
      kind: 'done',
      placed: BOOK_LESSONS.map((l) => l.id),
      stoppedAt: null,
    });
  });

  it('stops after the first chapter with fewer than half its lessons passed', () => {
    const ch2 = new Set(LESSONS.filter((l) => l.chapter === 2).map((l) => l.id));
    const result = answerAll(plan, (id) => !ch2.has(id));
    expect(result.stoppedAt).toBe(2);
    expect(result.placed).toEqual(LESSONS.filter((l) => l.chapter === 1).map((l) => l.id));
  });

  it('keeps going when half or more of a chapter passes, and skips the rest of a failed lesson', () => {
    const tiny: PlacementChapter[] = [
      {
        chapter: 1,
        lessons: ['a', 'b'].map((id) => ({
          lesson: { ...LESSONS[0], id } as (typeof LESSONS)[number],
          questions: [
            { lessonId: id, drillId: 'd', tier: 0, mode: 'read' },
            { lessonId: id, drillId: 'd', tier: 0, mode: 'hear' },
          ],
        })),
      },
      {
        chapter: 2,
        lessons: [
          {
            lesson: { ...LESSONS[0], id: 'c' } as (typeof LESSONS)[number],
            questions: [{ lessonId: 'c', drillId: 'e', tier: 0, mode: 'read' }],
          },
        ],
      },
    ];
    // a: wrong first answer (its hear question is skipped); b: both right → 1 of 2 passes, so go on.
    expect(placementProgress(tiny, [false])).toMatchObject({
      kind: 'question',
      question: { lessonId: 'b', mode: 'read' },
    });
    expect(placementProgress(tiny, [false, true, true])).toMatchObject({
      kind: 'question',
      question: { lessonId: 'c' },
      chapterNumber: 2,
      chapterCount: 2,
    });
    expect(placementProgress(tiny, [false, true, true, true])).toEqual({
      kind: 'done',
      placed: ['b', 'c'],
      stoppedAt: null,
    });
    expect(placedKeys(tiny, ['b', 'c'])).toEqual([
      { drillId: 'd', tier: 0, mode: 'read' },
      { drillId: 'd', tier: 0, mode: 'hear' },
      { drillId: 'e', tier: 0, mode: 'read' },
    ]);
  });
});
