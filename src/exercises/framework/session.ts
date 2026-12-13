/**
 * A drill session as a pure state machine (PLAN §6 "Runner"): N questions, streaks, accuracy, response
 * time, and difficulty that ramps with accuracy.
 *
 * Each question's RNG is seeded from the session seed and the question number, so a session is fully
 * reproducible from its plan (handy for tests and bug reports) and the state stays plain data.
 *
 * Ramping (DECISIONS.md, M2): after RAMP_UP_STREAK correct answers in a row the next questions come
 * from the next tier ("stretch" questions); two misses in a row step back down, never below the tier
 * the session started at. The SRS grade uses only the starting tier's questions, so a stretch that goes
 * badly doesn't count against the skill being reviewed.
 */
import type { Drill } from './drill';
import { createRng } from './rng';
import type { Answer, CheckResult, Confusion, Mode, Question } from './types';

export const RAMP_UP_STREAK = 4;
export const RAMP_DOWN_MISSES = 2;
/** How many times to re-roll a question that repeats the previous one. */
const MAX_REROLLS = 8;

export interface SessionPlan {
  drill: Drill;
  tier: number;
  mode: Mode;
  length: number;
  seed: number;
}

export interface QuestionRecord {
  question: Question;
  tier: number;
  /** Right, but slower than the tier's target time (timed drills only). */
  slow: boolean;
  answer: Answer;
  result: CheckResult;
  ms: number;
}

export interface SessionState {
  plan: SessionPlan;
  /** The question on screen (also while its feedback shows). */
  current: Question;
  currentTier: number;
  /** Feedback for `current` once answered; null while waiting for an answer. */
  lastResult: CheckResult | null;
  records: QuestionRecord[];
  streak: number;
  bestStreak: number;
  /** Consecutive answers at the current tier, for ramping. */
  tierRun: number;
  missRun: number;
  done: boolean;
}

function questionSeed(seed: number, index: number, attempt: number): number {
  // Large odd multipliers spread neighbouring indices across the seed space.
  return (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(attempt, 0x85ebca6b)) >>> 0;
}

function generateQuestion(
  plan: SessionPlan,
  tier: number,
  index: number,
  previous?: Question,
): Question {
  const params = plan.drill.tiers[tier]?.params;
  let q = plan.drill.generator.generate(
    createRng(questionSeed(plan.seed, index, 0)),
    params,
    plan.mode,
  );
  for (let attempt = 1; previous && q.id === previous.id && attempt <= MAX_REROLLS; attempt++) {
    q = plan.drill.generator.generate(
      createRng(questionSeed(plan.seed, index, attempt)),
      params,
      plan.mode,
    );
  }
  return q;
}

function isSlow(correct: boolean, ms: number, targetMs: number | undefined): boolean {
  return correct && targetMs !== undefined && ms > targetMs;
}

export function startSession(plan: SessionPlan): SessionState {
  if (plan.length < 1) throw new Error('A session needs at least one question');
  if (!plan.drill.tiers[plan.tier])
    throw new Error(`Drill ${plan.drill.id} has no tier ${plan.tier}`);
  if (!plan.drill.modes.includes(plan.mode)) {
    throw new Error(`Drill ${plan.drill.id} has no ${plan.mode} mode`);
  }
  return {
    plan,
    current: generateQuestion(plan, plan.tier, 0),
    currentTier: plan.tier,
    lastResult: null,
    records: [],
    streak: 0,
    bestStreak: 0,
    tierRun: 0,
    missRun: 0,
    done: false,
  };
}

/** Record an answer to the current question. `ms` is how long it took. */
export function answerQuestion(s: SessionState, answer: Answer, ms: number): SessionState {
  if (s.lastResult || s.done) return s;
  const result = s.plan.drill.generator.check(s.current, answer);
  const streak = result.correct ? s.streak + 1 : 0;
  return {
    ...s,
    lastResult: result,
    records: [
      ...s.records,
      {
        question: s.current,
        tier: s.currentTier,
        answer,
        result,
        ms,
        slow: isSlow(result.correct, ms, s.plan.drill.tiers[s.currentTier]?.targetMs),
      },
    ],
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    tierRun: result.correct ? s.tierRun + 1 : 0,
    missRun: result.correct ? 0 : s.missRun + 1,
  };
}

/** Move on after feedback: the next question, or the end of the session. */
export function nextQuestion(s: SessionState): SessionState {
  if (!s.lastResult || s.done) return s;
  if (s.records.length >= s.plan.length) return { ...s, done: true };
  let tier = s.currentTier;
  let { tierRun, missRun } = s;
  if (tierRun >= RAMP_UP_STREAK && s.plan.drill.tiers[tier + 1]) {
    tier += 1;
    tierRun = 0;
  } else if (missRun >= RAMP_DOWN_MISSES && tier > s.plan.tier) {
    tier -= 1;
    tierRun = 0;
    missRun = 0;
  }
  return {
    ...s,
    current: generateQuestion(s.plan, tier, s.records.length, s.current),
    currentTier: tier,
    lastResult: null,
    tierRun,
    missRun,
  };
}

export interface SessionSummary {
  drillId: string;
  tier: number;
  mode: Mode;
  total: number;
  correct: number;
  /**
   * Accuracy on the starting tier's questions: what the SRS grade is based on. In timed drills a slow
   * right answer counts half.
   */
  baseAccuracy: number;
  /** Right answers slower than the target time (timed drills). */
  slow: number;
  /** The starting tier's target time, if the drill is timed. */
  targetMs?: number;
  /** Questions from higher tiers (after ramping up). */
  stretch: { asked: number; correct: number };
  bestStreak: number;
  medianMs: number;
  confusions: Confusion[];
}

export function summarize(s: SessionState): SessionSummary {
  const base = s.records.filter((r) => r.tier === s.plan.tier);
  const stretch = s.records.filter((r) => r.tier > s.plan.tier);
  const count = (rs: QuestionRecord[]) => rs.filter((r) => r.result.correct).length;
  // A slow right answer earns half credit towards the grade.
  const credit = (rs: QuestionRecord[]) =>
    rs.reduce((n, r) => n + (r.result.correct ? (r.slow ? 0.5 : 1) : 0), 0);
  const targetMs = s.plan.drill.tiers[s.plan.tier]?.targetMs;
  const times = s.records.map((r) => r.ms).sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const medianMs =
    times.length === 0
      ? 0
      : times.length % 2
        ? (times[mid] ?? 0)
        : ((times[mid - 1] ?? 0) + (times[mid] ?? 0)) / 2;
  return {
    drillId: s.plan.drill.id,
    tier: s.plan.tier,
    mode: s.plan.mode,
    total: s.records.length,
    correct: count(s.records),
    baseAccuracy: base.length ? credit(base) / base.length : 0,
    slow: s.records.filter((r) => r.slow).length,
    ...(targetMs ? { targetMs } : {}),
    stretch: { asked: stretch.length, correct: count(stretch) },
    bestStreak: s.bestStreak,
    medianMs,
    confusions: s.records.flatMap((r) => (r.result.confusion ? [r.result.confusion] : [])),
  };
}
