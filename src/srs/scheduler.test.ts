import { DAY, T0 } from '../test/srsFixtures';
import { createFsrsScheduler } from './scheduler';

describe('FSRS scheduler', () => {
  it('schedules a first good session days ahead, not minutes', async () => {
    const s = await createFsrsScheduler({ fuzz: false });
    const fresh = s.newCard(T0);
    expect(fresh.due).toBe(T0);
    expect(fresh.reps).toBe(0);
    const good = s.review(fresh, 'good', T0);
    expect(good.due - T0).toBe(3 * DAY);
    expect(good.reps).toBe(1);
    expect(good.lastReview).toBe(T0);
  });

  it('spaces further with each success and resets after a failure', async () => {
    const s = await createFsrsScheduler({ fuzz: false });
    const days = (c: { due: number }, from: number) => Math.round((c.due - from) / DAY);
    const once = s.review(s.newCard(T0), 'easy', T0);
    const twice = s.review(once, 'easy', once.due);
    expect(days(once, T0)).toBeGreaterThan(3);
    expect(days(twice, once.due)).toBeGreaterThan(days(once, T0));
    const failed = s.review(twice, 'again', twice.due);
    // A lapse brings it back much sooner (FSRS keeps some of the memory, so not necessarily 1 day).
    expect(days(failed, twice.due)).toBeLessThan(days(twice, once.due) / 4);
    expect(failed.lapses).toBe(1);
    // Cards survive a round trip through plain data (what IndexedDB stores).
    const stored = structuredClone(failed);
    expect(s.review(stored, 'hard', failed.due).due).toBeGreaterThan(failed.due);
  });
});
