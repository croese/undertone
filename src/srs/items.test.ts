import { DAY, T0, item, summary } from '../test/srsFixtures';
import { applySession, isDue, isTierOpen, itemId, ratingFor, unlocksNext } from './items';
import type { Scheduler } from './scheduler';
import { card } from '../test/srsFixtures';

/** A scheduler that just records the rating and moves the due date by a fixed amount. */
const ratings: string[] = [];
const fakeScheduler: Scheduler = {
  newCard: (now) => ({ ...card(now), reps: 0 }),
  review: (c, rating, now) => {
    ratings.push(rating);
    return { ...c, due: now + DAY, reps: c.reps + 1 };
  },
};

describe('SRS items', () => {
  it('ids combine drill, tier and mode', () => {
    expect(itemId({ drillId: 'intervals.perfect', tier: 1, mode: 'hear' })).toBe(
      'intervals.perfect/1/hear',
    );
  });

  it('rates sessions by accuracy', () => {
    expect([0, 0.59, 0.6, 0.79, 0.8, 0.94, 0.95, 1].map(ratingFor)).toEqual([
      'again',
      'again',
      'hard',
      'hard',
      'good',
      'good',
      'easy',
      'easy',
    ]);
  });

  it('opens the next tier on high accuracy or good stretch questions', () => {
    expect(unlocksNext(summary({ baseAccuracy: 0.85 }))).toBe(true);
    expect(unlocksNext(summary({ baseAccuracy: 0.8 }))).toBe(false);
    expect(unlocksNext(summary({ baseAccuracy: 0.5, stretch: { asked: 4, correct: 3 } }))).toBe(
      true,
    );
    expect(unlocksNext(summary({ baseAccuracy: 0.5, stretch: { asked: 2, correct: 2 } }))).toBe(
      false,
    );
  });

  it('creates an item on the first session and updates it later', () => {
    const first = applySession(undefined, summary({ baseAccuracy: 0.9 }), fakeScheduler, T0);
    expect(first.item).toMatchObject({
      id: 'd/0/read',
      introducedAt: T0,
      lastAccuracy: 0.9,
      unlockedNext: true,
    });
    expect(first.item.card.reps).toBe(1);
    expect(first).toMatchObject({ rating: 'good', unlocked: true });

    const later = applySession(first.item, summary({ baseAccuracy: 0.5 }), fakeScheduler, T0 + DAY);
    expect(later.item.introducedAt).toBe(T0);
    expect(later.item.unlockedNext).toBe(true); // once open, stays open
    expect(later).toMatchObject({ rating: 'again', unlocked: false });
    expect(later.item.card.reps).toBe(2);
  });

  it('knows which tiers are open and what is due', () => {
    const items = new Map([
      ['d/0/read', item('d', 0, 'read', T0 - DAY, true)],
      ['d/0/hear', item('d', 0, 'hear', T0 + DAY, false)],
    ]);
    expect(isTierOpen(items, 'd', 0, 'play')).toBe(true);
    expect(isTierOpen(items, 'd', 1, 'read')).toBe(true);
    expect(isTierOpen(items, 'd', 1, 'hear')).toBe(false);
    expect(isTierOpen(items, 'd', 2, 'read')).toBe(false);
    expect(isDue(item('d', 0, 'read', T0), T0)).toBe(true);
    expect(isDue(item('d', 0, 'read', T0 + 1), T0)).toBe(false);
  });
});
