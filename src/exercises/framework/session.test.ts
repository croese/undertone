import type { Drill } from './drill';
import { randomInt } from './rng';
import {
  answerQuestion,
  nextQuestion,
  RAMP_DOWN_MISSES,
  RAMP_UP_STREAK,
  type SessionPlan,
  type SessionState,
  startSession,
  summarize,
} from './session';
import type { Answer, Generator } from './types';

const right: Answer = { kind: 'choice', id: 'right' };
const wrong: Answer = { kind: 'choice', id: 'wrong' };

/** Questions carry their tier's level; the answer "right" is correct, anything else is wrong. */
const fake: Generator<{ level: number; variety: number }, { level: number }> = {
  id: 'fake',
  modes: ['read', 'hear'],
  parse: (p) => p as { level: number; variety: number },
  generate: (rng, params, mode) => ({
    id: `L${params.level}-${randomInt(rng, params.variety)}`,
    generator: 'fake',
    mode,
    prompt: { text: `Level ${params.level}` },
    input: { kind: 'choice', options: [] },
    data: { level: params.level },
  }),
  solve: () => right,
  check: (_q, a) => {
    const correct = a.kind === 'choice' && a.id === 'right';
    return {
      correct,
      feedback: { message: '', answer: { clef: 'treble', columns: [] }, audio: [] },
      ...(correct ? {} : { confusion: { topic: 't', expected: 'right', given: 'wrong' } }),
    };
  },
};

function drill(variety = 1000): Drill {
  return {
    id: 'fake.drill',
    title: 'Fake',
    description: '',
    chapter: 1,
    section: '1.1',
    order: 0,
    generator: fake,
    modes: ['read', 'hear'],
    tiers: [0, 1, 2].map((level) => ({ label: `T${level}`, params: { level, variety } })),
  };
}

const plan = (over: Partial<SessionPlan> = {}): SessionPlan => ({
  drill: drill(),
  tier: 0,
  mode: 'read',
  length: 10,
  seed: 5,
  ...over,
});

function run(s: SessionState, answers: Answer[], ms = 1000): SessionState {
  for (const a of answers) s = nextQuestion(answerQuestion(s, a, ms));
  return s;
}

describe('drill session', () => {
  it('starts with a question from the chosen tier and validates the plan', () => {
    const s = startSession(plan({ tier: 1 }));
    expect(s.current.prompt.text).toBe('Level 1');
    expect(s.lastResult).toBeNull();
    expect(() => startSession(plan({ length: 0 }))).toThrow();
    expect(() => startSession(plan({ tier: 7 }))).toThrow(/no tier 7/);
    expect(() => startSession(plan({ mode: 'play' }))).toThrow(/no play mode/);
  });

  it('is reproducible from its seed', () => {
    const a = run(startSession(plan()), [right, wrong, right]);
    const b = run(startSession(plan()), [right, wrong, right]);
    expect(a.current.id).toBe(b.current.id);
    expect(a.records.map((r) => r.question.id)).toEqual(b.records.map((r) => r.question.id));
  });

  it('shows feedback before moving on, and ignores a second answer', () => {
    const s = answerQuestion(startSession(plan()), wrong, 1200);
    expect(s.lastResult?.correct).toBe(false);
    expect(answerQuestion(s, right, 10)).toBe(s);
    const n = nextQuestion(s);
    expect(n.lastResult).toBeNull();
    expect(nextQuestion(n)).toBe(n); // can't skip an unanswered question
  });

  it('never repeats the previous question when there is a choice', () => {
    let s = startSession(plan({ drill: drill(2), length: 30 }));
    for (let i = 0; i < 29; i++) {
      const before = s.current.id;
      s = nextQuestion(answerQuestion(s, right, 1));
      if (s.currentTier === 0 && before.startsWith('L0')) expect(s.current.id).not.toBe(before);
    }
  });

  it('counts streaks and ends after the last question', () => {
    let s = run(startSession(plan({ length: 4 })), [right, right, wrong]);
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
    s = answerQuestion(s, right, 1);
    expect(s.done).toBe(false);
    s = nextQuestion(s);
    expect(s.done).toBe(true);
    expect(nextQuestion(s)).toBe(s);
    expect(answerQuestion(s, right, 1)).toBe(s);
  });

  it(`ramps up after ${RAMP_UP_STREAK} right in a row and back down after ${RAMP_DOWN_MISSES} misses`, () => {
    let s = run(startSession(plan({ length: 20 })), Array<Answer>(RAMP_UP_STREAK).fill(right));
    expect(s.currentTier).toBe(1);
    expect(s.current.prompt.text).toBe('Level 1');
    s = run(s, Array<Answer>(RAMP_UP_STREAK).fill(right));
    expect(s.currentTier).toBe(2);
    s = run(s, Array<Answer>(RAMP_UP_STREAK).fill(right));
    expect(s.currentTier).toBe(2); // no tier 3
    s = run(s, [wrong, wrong]);
    expect(s.currentTier).toBe(1);
    s = run(s, [wrong, wrong]);
    expect(s.currentTier).toBe(0);
    s = run(s, [wrong, wrong]);
    expect(s.currentTier).toBe(0); // never below the starting tier
  });

  it('summarizes, grading only the starting tier', () => {
    const s = run(
      startSession(plan({ length: 7 })),
      [right, right, right, right, wrong, right, wrong],
      2000,
    );
    const sum = summarize(s);
    expect(sum).toMatchObject({
      drillId: 'fake.drill',
      tier: 0,
      mode: 'read',
      total: 7,
      correct: 5,
      baseAccuracy: 1,
      stretch: { asked: 3, correct: 1 },
      bestStreak: 4,
      medianMs: 2000,
    });
    expect(sum.confusions).toHaveLength(2);
  });

  it('gives half credit for right answers slower than the tier target', () => {
    const timed = drill();
    timed.tiers = timed.tiers.map((t) => ({ ...t, targetMs: 2000 }));
    let s = startSession(plan({ drill: timed, length: 4 }));
    s = nextQuestion(answerQuestion(s, right, 1500));
    s = nextQuestion(answerQuestion(s, right, 2500));
    expect(s.records.map((r) => r.slow)).toEqual([false, true]);
    s = nextQuestion(answerQuestion(s, wrong, 2500));
    s = answerQuestion(s, right, 2000);
    const sum = summarize(s);
    // Slow answers still count as correct; only the grade halves them: (1 + 0.5 + 0 + 1) / 4.
    expect(sum).toMatchObject({ correct: 3, slow: 1, targetMs: 2000, baseAccuracy: 0.625 });
    // A wrong answer is never "slow", and untimed drills have no target.
    expect(s.records[2]?.slow).toBe(false);
    const untimed = summarize(run(startSession(plan({ length: 1 })), [right], 99_000));
    expect(untimed.slow).toBe(0);
    expect(untimed.targetMs).toBeUndefined();
  });

  it('takes the middle of an even number of times', () => {
    let s = startSession(plan({ length: 2 }));
    s = nextQuestion(answerQuestion(s, right, 1000));
    s = answerQuestion(s, right, 3000);
    expect(summarize(s).medianMs).toBe(2000);
    expect(summarize(startSession(plan())).medianMs).toBe(0);
    expect(summarize(startSession(plan())).baseAccuracy).toBe(0);
  });
});
