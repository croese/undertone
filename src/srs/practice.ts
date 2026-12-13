/**
 * Builds the "Review due" queue and the "Practice today" plan (PLAN §6 "Daily Practice").
 *
 * Practice today is a list of short blocks (one drill tier in one mode each): about 50% due reviews,
 * 30% weak-spot drills (targeted at recent confusions, practice-only: no SRS item) and 20% new material
 * (PLAN §6); a share with too little to fill it passes its blocks on. New material comes
 * in course order, rotating modes (read, hear, write, play) so notation and ear get equal time, but
 * only from a window of two chapters (the earliest one with anything new, and the next) so a mode
 * with nothing early in the course doesn't pull in drills from much later. The rest follows after.
 */
import type { Mode } from '../exercises/framework/types';
import { isDue, isTierOpen, itemId, type SrsItem, type SrsItemKey } from './items';
import type { WeakSpot } from './weakSpots';

/** What the builder needs to know about a drill (kept minimal so srs/ doesn't depend on exercises/). */
export interface DrillInfo {
  id: string;
  modes: readonly Mode[];
  tierCount: number;
  /** Course chapter; drills without one count as chapter 1. */
  chapter?: number;
}

export interface PracticeBlock extends SrsItemKey {
  reason: 'review' | 'weak' | 'new';
  questions: number;
  /** Weak-spot blocks: the weak spot's key (srs/weakSpots.ts); the drill is narrowed to it. */
  focus?: string;
}

export const BLOCK_QUESTIONS = 8;
export const SECONDS_PER_QUESTION = 10;
export const REVIEW_SHARE = 0.5;
export const WEAK_SHARE = 0.3;
const MODE_ROTATION: readonly Mode[] = ['read', 'hear', 'write', 'play'];

/** Due items, most overdue first. */
export function dueItems(items: Iterable<SrsItem>, now: number): SrsItem[] {
  return [...items].filter((i) => isDue(i, now)).sort((a, b) => a.card.due - b.card.due);
}

export function reviewQueue(items: Iterable<SrsItem>, now: number): PracticeBlock[] {
  return dueItems(items, now).map((i) => ({
    drillId: i.drillId,
    tier: i.tier,
    mode: i.mode,
    reason: 'review',
    questions: BLOCK_QUESTIONS,
  }));
}

/** How many chapters new material is drawn from at once (see the file comment). */
const CHAPTER_WINDOW = 2;

/** Items not started yet whose tier is open, in course order, rotating through the modes. */
export function newMaterial(
  drills: readonly DrillInfo[],
  items: ReadonlyMap<string, SrsItem>,
): SrsItemKey[] {
  const open: (SrsItemKey & { chapter: number })[] = [];
  for (const d of drills) {
    for (const mode of d.modes) {
      for (let tier = 0; tier < d.tierCount; tier++) {
        const key = { drillId: d.id, tier, mode };
        if (items.has(itemId(key))) continue;
        if (isTierOpen(items, d.id, tier, mode)) open.push({ ...key, chapter: d.chapter ?? 1 });
        break; // only the lowest unstarted tier of each drill/mode
      }
    }
  }
  const first = Math.min(...open.map((k) => k.chapter));
  const inWindow = (k: { chapter: number }) => k.chapter < first + CHAPTER_WINDOW;
  return [...rotate(open.filter(inWindow)), ...rotate(open.filter((k) => !inWindow(k)))].map(
    ({ drillId, tier, mode }) => ({ drillId, tier, mode }),
  );
}

/** Take one key per mode in turn (read, hear, write, play), keeping course order within a mode. */
function rotate<K extends SrsItemKey>(keys: readonly K[]): K[] {
  const perMode = MODE_ROTATION.map((m) => keys.filter((k) => k.mode === m));
  const out: K[] = [];
  for (let i = 0; out.length < keys.length; i++) {
    for (const list of perMode) {
      const next = list[i];
      if (next) out.push(next);
    }
  }
  return out;
}

/**
 * One block per weak spot, strongest first, on the drill, tier and mode of its latest mistake. Spots
 * whose drill, tier or mode no longer exists are skipped.
 */
export function weakBlocks(
  spots: readonly WeakSpot[],
  drills: readonly DrillInfo[],
): PracticeBlock[] {
  return spots.flatMap((spot) => {
    const { drillId, tier, mode } = spot.target;
    const drill = drills.find((d) => d.id === drillId);
    if (!drill || tier >= drill.tierCount || !drill.modes.includes(mode)) return [];
    return [{ drillId, tier, mode, reason: 'weak', questions: BLOCK_QUESTIONS, focus: spot.key }];
  });
}

export interface PracticeOptions {
  drills: readonly DrillInfo[];
  items: ReadonlyMap<string, SrsItem>;
  now: number;
  minutes: number;
  /** Weak-spot blocks to draw from (`weakBlocks`), strongest first. */
  weak?: readonly PracticeBlock[];
}

export function buildPractice({
  drills,
  items,
  now,
  minutes,
  weak = [],
}: PracticeOptions): PracticeBlock[] {
  const blockCount = Math.max(
    1,
    Math.round((minutes * 60) / (SECONDS_PER_QUESTION * BLOCK_QUESTIONS)),
  );
  const reviews = reviewQueue(items.values(), now);
  const fresh: PracticeBlock[] = newMaterial(drills, items).map((k) => ({
    ...k,
    reason: 'new',
    questions: BLOCK_QUESTIONS,
  }));
  const lists = [reviews, weak, fresh];
  const reviewWant = Math.round(blockCount * REVIEW_SHARE);
  const weakWant = Math.round(blockCount * WEAK_SHARE);
  const wants = [reviewWant, weakWant, Math.max(0, blockCount - reviewWant - weakWant)];
  const counts = lists.map((list, i) => Math.min(list.length, wants[i] ?? 0));
  // A share without enough blocks passes the rest on: to reviews first, then weak spots, then new.
  let spare = blockCount - counts.reduce((a, b) => a + b, 0);
  lists.forEach((list, i) => {
    const extra = Math.min(spare, list.length - (counts[i] ?? 0));
    counts[i] = (counts[i] ?? 0) + extra;
    spare -= extra;
  });
  return interleave(lists.map((list, i) => list.slice(0, counts[i])));
}

/**
 * Spread the lists evenly through each other (R W R N R W …): each block's place is its fraction of the
 * way through its own list; ties go to the earlier list.
 */
function interleave(lists: readonly PracticeBlock[][]): PracticeBlock[] {
  return lists
    .flatMap((list, l) => list.map((block, i) => ({ block, at: (i + 0.5) / list.length, l })))
    .sort((a, b) => a.at - b.at || a.l - b.l)
    .map((x) => x.block);
}
