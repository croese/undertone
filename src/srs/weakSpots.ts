/**
 * Weak spots (PLAN §6 "Mistake tracking", DECISIONS.md "M3b decisions"): which confusions to practise.
 *
 * Every wrong answer is logged as a confusion (topic, expected → given). A weak spot is one confused
 * pair in one topic, both ways round ("m6 taken for M6" and "M6 taken for m6" are the same weak spot),
 * so its targeted drill covers both. Each mistake counts less as it ages: its weight halves every
 * HALF_LIFE_DAYS. A targeted session for the weak spot at HEAL_ACCURACY or better clears it: mistakes
 * before that session stop counting (they still show in the trend, which is history).
 *
 * Pure: the progress store passes in the rows; nothing here touches IndexedDB.
 */
import type { Confusion, Mode } from '../exercises/framework/types';

export const HALF_LIFE_DAYS = 14;
export const HEAL_ACCURACY = 0.9;
/** Below this a weak spot isn't listed (one mistake four weeks ago weighs 0.25). */
export const MIN_WEIGHT = 0.25;
export const TREND_WEEKS = 6;
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

export interface MistakeRecord {
  drillId: string;
  tier: number;
  mode: Mode;
  topic: string;
  expected: string;
  given: string;
  date: number;
}

/** A finished targeted session: which weak spot, how well, when. */
export interface FocusRecord {
  key: string;
  accuracy: number;
  date: number;
}

export interface WeakSpot {
  key: string;
  topic: string;
  /** The two confused answers, sorted. */
  pair: [string, string];
  /** Counted mistakes each way round, most first. */
  directions: { expected: string; given: string; count: number }[];
  weight: number;
  /** Mistakes counted (since the last clear). */
  count: number;
  lastSeen: number;
  /** Where the latest mistake happened: the targeted drill runs this drill, tier and mode. */
  target: { drillId: string; tier: number; mode: Mode };
  /** The latest mistake's confusion, given to the generator's `focus`. */
  confusion: Confusion;
  /** Mistakes per week over the last TREND_WEEKS weeks, oldest first (all of them, cleared or not). */
  trend: number[];
}

/** A stable id for a confused pair in a topic (order of the pair doesn't matter). */
export function weakSpotKey(topic: string, a: string, b: string): string {
  return JSON.stringify([topic, ...[a, b].sort()]);
}

/** The confusion a key stands for, or null if it isn't one. */
export function parseWeakSpotKey(key: string): Confusion | null {
  try {
    const value: unknown = JSON.parse(key);
    if (
      Array.isArray(value) &&
      value.length === 3 &&
      value.every((v): v is string => typeof v === 'string')
    ) {
      const [topic, expected, given] = value as [string, string, string];
      return { topic, expected, given };
    }
  } catch {
    // not JSON
  }
  return null;
}

/** Weight of one mistake now: 1 when fresh, halving every HALF_LIFE_DAYS. */
export function decay(age: number): number {
  return 0.5 ** (Math.max(0, age) / (HALF_LIFE_DAYS * DAY));
}

/** When each weak spot was last cleared by a good targeted session. */
function clearedAt(focus: readonly FocusRecord[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of focus) {
    if (f.accuracy >= HEAL_ACCURACY) out.set(f.key, Math.max(out.get(f.key) ?? 0, f.date));
  }
  return out;
}

export function findWeakSpots(
  mistakes: readonly MistakeRecord[],
  focus: readonly FocusRecord[],
  now: number,
): WeakSpot[] {
  const cleared = clearedAt(focus);
  const groups = new Map<string, MistakeRecord[]>();
  for (const m of mistakes) {
    if (m.expected === m.given) continue;
    const key = weakSpotKey(m.topic, m.expected, m.given);
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  }

  const spots: WeakSpot[] = [];
  for (const [key, all] of groups) {
    const since = cleared.get(key) ?? -Infinity;
    const counted = all.filter((m) => m.date > since);
    const weight = counted.reduce((w, m) => w + decay(now - m.date), 0);
    if (weight < MIN_WEIGHT) continue;
    const latest = counted.reduce((a, b) => (b.date >= a.date ? b : a));
    const ways = new Map<string, { expected: string; given: string; count: number }>();
    for (const m of counted) {
      const way = `${m.expected}\u0000${m.given}`;
      const entry = ways.get(way) ?? { expected: m.expected, given: m.given, count: 0 };
      entry.count++;
      ways.set(way, entry);
    }
    const trend = Array.from({ length: TREND_WEEKS }, () => 0);
    for (const m of all) {
      const weeksAgo = Math.floor((now - m.date) / WEEK);
      if (weeksAgo >= 0 && weeksAgo < TREND_WEEKS) {
        const i = TREND_WEEKS - 1 - weeksAgo;
        trend[i] = (trend[i] ?? 0) + 1;
      }
    }
    spots.push({
      key,
      topic: latest.topic,
      pair: [latest.expected, latest.given].sort() as [string, string],
      directions: [...ways.values()].sort((a, b) => b.count - a.count),
      weight,
      count: counted.length,
      lastSeen: latest.date,
      target: { drillId: latest.drillId, tier: latest.tier, mode: latest.mode },
      confusion: { topic: latest.topic, expected: latest.expected, given: latest.given },
      trend,
    });
  }
  return spots.sort((a, b) => b.weight - a.weight || b.lastSeen - a.lastSeen);
}

/** Mistakes older than this can't reach MIN_WEIGHT alone; loading a bit beyond the trend is enough. */
export const LOOKBACK_MS = Math.max(TREND_WEEKS * WEEK, 8 * WEEK);
