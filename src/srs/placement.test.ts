import { isDue } from './items';
import { itemLevel } from './mastery';
import { PLACED_DAYS, placedItem } from './placement';
import { createFsrsScheduler } from './scheduler';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 14);

describe('placedItem', () => {
  it('is reviewed now and next due about three weeks later', async () => {
    const scheduler = await createFsrsScheduler({ fuzz: false });
    const item = placedItem({ drillId: 'notes.treble', tier: 0, mode: 'read' }, scheduler, NOW);
    expect(item.id).toBe('notes.treble/0/read');
    expect(item.card.lastReview).toBe(NOW);
    expect(item.card.scheduledDays).toBeGreaterThanOrEqual(PLACED_DAYS);
    expect(item.card.due - NOW).toBe(item.card.scheduledDays * DAY);
    expect(item.card.reps).toBeGreaterThan(0);
    expect(isDue(item, NOW + 7 * DAY)).toBe(false);
    expect(isDue(item, item.card.due)).toBe(true);
    expect(item.unlockedNext).toBe(true);
  });

  it('counts as at least familiar on the course map', async () => {
    const scheduler = await createFsrsScheduler({ fuzz: false });
    const item = placedItem({ drillId: 'x', tier: 0, mode: 'hear' }, scheduler, NOW);
    expect(['familiar', 'mastered']).toContain(itemLevel(item));
  });

  it('works with fuzzed intervals too', async () => {
    const scheduler = await createFsrsScheduler();
    const item = placedItem({ drillId: 'x', tier: 1, mode: 'read' }, scheduler, NOW);
    expect(item.card.lastReview).toBe(NOW);
    expect(item.card.due).toBeGreaterThanOrEqual(NOW + PLACED_DAYS * DAY * 0.9);
  });
});
