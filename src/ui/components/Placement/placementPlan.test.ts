import { LESSONS } from '../../../content/curriculum';
import { DRILLS } from '../../../exercises/drills';
import {
  type PlacementChapter,
  placedKeys,
  placementPlan,
  placementProgress,
} from './placementPlan';

const plan = placementPlan(LESSONS, DRILLS);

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

describe('placementPlan', () => {
  it('covers every chapter with lessons, in course order (chapter 4 joins in M5b)', () => {
    expect(plan.map((c) => c.chapter)).toEqual([1, 2, 3, 5, 6, 7, 8]);
    expect(plan.flatMap((c) => c.lessons).length).toBe(
      LESSONS.filter((l) => l.chapter !== 4).length,
    );
  });

  it('asks one or two read/hear questions per lesson (write only where nothing else exists), from drills that have those modes', () => {
    for (const { lessons } of plan) {
      for (const { lesson, questions } of lessons) {
        expect(questions.length).toBeGreaterThanOrEqual(1);
        expect(questions.length).toBeLessThanOrEqual(2);
        expect(['read', 'write']).toContain(questions[0]?.mode);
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

  it('takes about ten minutes for someone who knows everything', () => {
    const questions = plan.flatMap((c) => c.lessons).flatMap((l) => l.questions).length;
    expect(questions).toBeGreaterThan(30);
    expect(questions).toBeLessThanOrEqual(60);
  });
});

describe('placementProgress', () => {
  it('goes through everything when every answer is right', () => {
    const result = answerAll(plan, () => true);
    expect(result).toEqual({
      kind: 'done',
      placed: LESSONS.filter((l) => l.chapter !== 4).map((l) => l.id),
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
