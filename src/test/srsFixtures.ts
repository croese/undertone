/** Helpers for SRS tests: a deterministic scheduler and quick items/summaries. */
import type { SessionSummary } from '../exercises/framework/session';
import type { Mode } from '../exercises/framework/types';
import { itemId, type SrsItem } from '../srs/items';
import type { SrsCard } from '../srs/scheduler';

export const DAY = 86_400_000;
export const T0 = Date.UTC(2026, 11, 12, 10);

export function card(due: number): SrsCard {
  return {
    due,
    lastReview: due - DAY,
    stability: 3,
    difficulty: 5,
    state: 2,
    scheduleStatus: 'review',
    scheduledDays: 1,
    learningStep: 0,
    reps: 1,
    lapses: 0,
    cardId: 'c',
  };
}

export function item(
  drillId: string,
  tier: number,
  mode: Mode,
  due: number,
  unlockedNext = false,
): SrsItem {
  return {
    id: itemId({ drillId, tier, mode }),
    drillId,
    tier,
    mode,
    card: card(due),
    introducedAt: T0 - 10 * DAY,
    lastAccuracy: 0.9,
    unlockedNext,
  };
}

export function summary(over: Partial<SessionSummary> = {}): SessionSummary {
  return {
    drillId: 'd',
    tier: 0,
    mode: 'read',
    total: 10,
    correct: 9,
    baseAccuracy: 0.9,
    slow: 0,
    stretch: { asked: 0, correct: 0 },
    bestStreak: 5,
    medianMs: 3000,
    confusions: [],
    ...over,
  };
}
