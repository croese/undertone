import type { Mode } from '../exercises/framework/types';
import type { SrsCard } from './scheduler';
import { DAY, item, T0 } from '../test/srsFixtures';
import {
  bestLevel,
  drillMastery,
  FAMILIAR_DAYS,
  itemLevel,
  MASTERED_STABILITY,
  masteredShare,
} from './mastery';

function withCard(over: Partial<SrsCard>, drillId = 'd', mode: Mode = 'read') {
  const i = item(drillId, 0, mode, T0 + DAY);
  return { ...i, card: { ...i.card, ...over } };
}

describe('mastery', () => {
  it('reads the level from the card', () => {
    expect(itemLevel(withCard({ reps: 0 }))).toBe('new');
    expect(itemLevel(withCard({ scheduledDays: 2, stability: 3 }))).toBe('learning');
    expect(itemLevel(withCard({ scheduledDays: FAMILIAR_DAYS, stability: 9 }))).toBe('familiar');
    expect(itemLevel(withCard({ scheduledDays: 30, stability: MASTERED_STABILITY }))).toBe(
      'mastered',
    );
  });

  it("takes a drill's best item, and ignores other drills", () => {
    const items = [
      withCard({ scheduledDays: 1 }, 'd', 'read'),
      withCard({ scheduledDays: 8, stability: 10 }, 'd', 'hear'),
      withCard({ stability: 40 }, 'other', 'read'),
    ];
    expect(drillMastery('d', items)).toMatchObject({ level: 'familiar', best: { mode: 'hear' } });
    expect(drillMastery('none', items)).toEqual({ level: 'new', best: null });
  });

  it('combines levels', () => {
    expect(bestLevel([])).toBe('new');
    expect(bestLevel(['learning', 'mastered', 'familiar'])).toBe('mastered');
    expect(masteredShare([])).toBe(0);
    expect(masteredShare(['mastered', 'new', 'learning', 'mastered'])).toBe(0.5);
  });
});
