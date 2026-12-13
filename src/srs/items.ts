/**
 * SRS items and how a finished session updates one (PLAN §6, DECISIONS.md "M2 decisions").
 *
 * One item = drill × tier × mode: reading intervals and hearing them are scheduled separately, so a
 * weak ear can't hide behind strong reading. A session grades the item it started on; doing well also
 * unlocks the drill's next tier in that mode as new material.
 */
import type { SessionSummary } from '../exercises/framework/session';
import type { Mode } from '../exercises/framework/types';
import type { Scheduler, SrsCard, SrsRating } from './scheduler';

export interface SrsItemKey {
  drillId: string;
  tier: number;
  mode: Mode;
}

export interface SrsItem extends SrsItemKey {
  /** `drillId/tier/mode`, e.g. "intervals.perfect/0/hear". */
  id: string;
  card: SrsCard;
  introducedAt: number;
  lastAccuracy: number;
  /** The next tier (same drill and mode) is open. */
  unlockedNext: boolean;
}

export function itemId({ drillId, tier, mode }: SrsItemKey): string {
  return `${drillId}/${tier}/${mode}`;
}

/** Session accuracy → FSRS rating (DECISIONS.md, M2). */
export function ratingFor(accuracy: number): SrsRating {
  if (accuracy < 0.6) return 'again';
  if (accuracy < 0.8) return 'hard';
  if (accuracy < 0.95) return 'good';
  return 'easy';
}

/** Base accuracy that opens the next tier. */
export const UNLOCK_ACCURACY = 0.85;
/** …or enough stretch questions answered well after ramping up. */
export const UNLOCK_STRETCH = { asked: 3, accuracy: 0.75 };

export function unlocksNext(summary: SessionSummary): boolean {
  const { asked, correct } = summary.stretch;
  return (
    summary.baseAccuracy >= UNLOCK_ACCURACY ||
    (asked >= UNLOCK_STRETCH.asked && correct / asked >= UNLOCK_STRETCH.accuracy)
  );
}

export interface SessionOutcome {
  item: SrsItem;
  rating: SrsRating;
  /** This session opened the next tier. */
  unlocked: boolean;
}

export function applySession(
  existing: SrsItem | undefined,
  summary: SessionSummary,
  scheduler: Scheduler,
  now: number,
): SessionOutcome {
  const key = { drillId: summary.drillId, tier: summary.tier, mode: summary.mode };
  const rating = ratingFor(summary.baseAccuracy);
  const card = scheduler.review(existing?.card ?? scheduler.newCard(now), rating, now);
  const opens = unlocksNext(summary);
  return {
    item: {
      ...key,
      id: itemId(key),
      card,
      introducedAt: existing?.introducedAt ?? now,
      lastAccuracy: summary.baseAccuracy,
      unlockedNext: (existing?.unlockedNext ?? false) || opens,
    },
    rating,
    unlocked: opens && !existing?.unlockedNext,
  };
}

/** Tier 0 is always open; tier n once tier n − 1 (same drill and mode) unlocked it. */
export function isTierOpen(
  items: ReadonlyMap<string, SrsItem>,
  drillId: string,
  tier: number,
  mode: Mode,
): boolean {
  if (tier === 0) return true;
  return items.get(itemId({ drillId, tier: tier - 1, mode }))?.unlockedNext ?? false;
}

export function isDue(item: SrsItem, now: number): boolean {
  return item.card.due <= now;
}
