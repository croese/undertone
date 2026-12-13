/**
 * Builds the "Review due" queue and the "Practice today" plan (PLAN §6 "Daily Practice").
 *
 * Practice today is a list of short blocks (one drill tier in one mode each). M2 mixes due reviews
 * (about 70%) with new material (the rest); weak-spot drills take a share from M3. New material comes
 * in course order, rotating modes (read, hear, write, play) so notation and ear get equal time.
 */
import type { Mode } from '../exercises/framework/types';
import { isDue, isTierOpen, itemId, type SrsItem, type SrsItemKey } from './items';

/** What the builder needs to know about a drill (kept minimal so srs/ doesn't depend on exercises/). */
export interface DrillInfo {
  id: string;
  modes: readonly Mode[];
  tierCount: number;
}

export interface PracticeBlock extends SrsItemKey {
  reason: 'review' | 'new';
  questions: number;
}

export const BLOCK_QUESTIONS = 8;
export const SECONDS_PER_QUESTION = 10;
export const REVIEW_SHARE = 0.7;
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

/** Items not started yet whose tier is open, in course order, rotating through the modes. */
export function newMaterial(
  drills: readonly DrillInfo[],
  items: ReadonlyMap<string, SrsItem>,
): SrsItemKey[] {
  const perMode = new Map<Mode, SrsItemKey[]>(MODE_ROTATION.map((m) => [m, []]));
  for (const d of drills) {
    for (const mode of d.modes) {
      for (let tier = 0; tier < d.tierCount; tier++) {
        const key = { drillId: d.id, tier, mode };
        if (items.has(itemId(key))) continue;
        if (isTierOpen(items, d.id, tier, mode)) perMode.get(mode)?.push(key);
        break; // only the lowest unstarted tier of each drill/mode
      }
    }
  }
  const out: SrsItemKey[] = [];
  for (let i = 0; ; i++) {
    let added = false;
    for (const mode of MODE_ROTATION) {
      const next = perMode.get(mode)?.[i];
      if (next) {
        out.push(next);
        added = true;
      }
    }
    if (!added) return out;
  }
}

export interface PracticeOptions {
  drills: readonly DrillInfo[];
  items: ReadonlyMap<string, SrsItem>;
  now: number;
  minutes: number;
}

export function buildPractice({ drills, items, now, minutes }: PracticeOptions): PracticeBlock[] {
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
  let reviewCount = Math.min(reviews.length, Math.ceil(blockCount * REVIEW_SHARE));
  const newCount = Math.min(fresh.length, blockCount - reviewCount);
  // Not enough new material: give the spare blocks to reviews.
  reviewCount = Math.min(reviews.length, blockCount - newCount);
  return interleave(reviews.slice(0, reviewCount), fresh.slice(0, newCount));
}

/** Spread the shorter list evenly through the longer one: R R N R R N … */
function interleave(a: PracticeBlock[], b: PracticeBlock[]): PracticeBlock[] {
  const total = a.length + b.length;
  const out: PracticeBlock[] = [];
  let ia = 0;
  let ib = 0;
  for (let i = 0; i < total; i++) {
    const wantB =
      b.length > 0 && ib < b.length && (ia >= a.length || (ib + 1) * total <= (i + 1) * b.length);
    if (wantB) out.push(b[ib++] as PracticeBlock);
    else out.push(a[ia++] as PracticeBlock);
  }
  return out;
}
