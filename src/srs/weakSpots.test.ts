import { describe, expect, it } from 'vitest';
import {
  decay,
  findWeakSpots,
  HALF_LIFE_DAYS,
  type MistakeRecord,
  parseWeakSpotKey,
  TREND_WEEKS,
  weakSpotKey,
} from './weakSpots';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 13);

function mistake(
  expected: string,
  given: string,
  daysAgo: number,
  extra: Partial<MistakeRecord> = {},
): MistakeRecord {
  return {
    drillId: 'intervals.sixths',
    tier: 0,
    mode: 'hear',
    topic: 'interval',
    expected,
    given,
    date: NOW - daysAgo * DAY,
    ...extra,
  };
}

describe('weakSpotKey', () => {
  it('is the same both ways round and parses back', () => {
    const key = weakSpotKey('interval', 'M6', 'm6');
    expect(weakSpotKey('interval', 'm6', 'M6')).toBe(key);
    expect(parseWeakSpotKey(key)).toEqual({ topic: 'interval', expected: 'M6', given: 'm6' });
    expect(weakSpotKey('cadence', 'M6', 'm6')).not.toBe(key);
  });

  it('rejects anything that is not a key', () => {
    expect(parseWeakSpotKey('nope')).toBeNull();
    expect(parseWeakSpotKey('["a","b"]')).toBeNull();
    expect(parseWeakSpotKey('[1,2,3]')).toBeNull();
  });
});

describe('decay', () => {
  it('halves every half-life', () => {
    expect(decay(0)).toBe(1);
    expect(decay(HALF_LIFE_DAYS * DAY)).toBeCloseTo(0.5);
    expect(decay(2 * HALF_LIFE_DAYS * DAY)).toBeCloseTo(0.25);
    expect(decay(-DAY)).toBe(1);
  });
});

describe('findWeakSpots', () => {
  it('groups both directions of a pair, weights by age and ranks by weight', () => {
    const spots = findWeakSpots(
      [
        mistake('m6', 'M6', 1),
        mistake('M6', 'm6', 2),
        mistake('m6', 'M6', 20),
        mistake('P4', 'P5', 0),
      ],
      [],
      NOW,
    );
    expect(spots.map((s) => s.pair)).toEqual([
      ['M6', 'm6'],
      ['P4', 'P5'],
    ]);
    const [sixths] = spots;
    expect(sixths?.count).toBe(3);
    expect(sixths?.weight).toBeCloseTo(decay(DAY) + decay(2 * DAY) + decay(20 * DAY));
    expect(sixths?.directions).toEqual([
      { expected: 'm6', given: 'M6', count: 2 },
      { expected: 'M6', given: 'm6', count: 1 },
    ]);
    // The latest mistake says where to practise and what to focus on.
    expect(sixths?.confusion).toEqual({ topic: 'interval', expected: 'm6', given: 'M6' });
    expect(sixths?.lastSeen).toBe(NOW - DAY);
  });

  it('targets the drill, tier and mode of the latest mistake', () => {
    const [spot] = findWeakSpots(
      [
        mistake('m3', 'M3', 3, { drillId: 'a', tier: 0, mode: 'read' }),
        mistake('M3', 'm3', 1, { drillId: 'b', tier: 2, mode: 'hear' }),
      ],
      [],
      NOW,
    );
    expect(spot?.target).toEqual({ drillId: 'b', tier: 2, mode: 'hear' });
  });

  it('drops old mistakes below the minimum weight', () => {
    expect(findWeakSpots([mistake('m6', 'M6', 27)], [], NOW)).toHaveLength(1);
    expect(findWeakSpots([mistake('m6', 'M6', 40)], [], NOW)).toEqual([]);
  });

  it('a targeted session at 90% or better clears earlier mistakes; a weaker one does not', () => {
    const mistakes = [mistake('m6', 'M6', 3), mistake('M6', 'm6', 2)];
    const key = weakSpotKey('interval', 'm6', 'M6');
    expect(findWeakSpots(mistakes, [{ key, accuracy: 0.8, date: NOW - DAY }], NOW)).toHaveLength(1);
    expect(findWeakSpots(mistakes, [{ key, accuracy: 0.9, date: NOW - DAY }], NOW)).toEqual([]);
    // A new mistake after the clear brings it back, counting only from the clear.
    const back = findWeakSpots(
      [...mistakes, mistake('m6', 'M6', 0)],
      [{ key, accuracy: 1, date: NOW - DAY }],
      NOW,
    );
    expect(back[0]?.count).toBe(1);
    // The trend still shows the history.
    expect(back[0]?.trend.at(-1)).toBe(3);
  });

  it('counts mistakes per week for the trend, oldest week first', () => {
    const [spot] = findWeakSpots(
      [
        mistake('m6', 'M6', 0),
        mistake('m6', 'M6', 6),
        mistake('m6', 'M6', 8),
        mistake('m6', 'M6', 36),
      ],
      [],
      NOW,
    );
    expect(spot?.trend).toHaveLength(TREND_WEEKS);
    expect(spot?.trend).toEqual([1, 0, 0, 0, 1, 2]);
  });

  it('ignores a "confusion" with itself', () => {
    expect(findWeakSpots([mistake('m6', 'm6', 0)], [], NOW)).toEqual([]);
  });
});
