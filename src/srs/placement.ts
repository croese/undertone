/**
 * SRS items for material placed out of in the placement test (M4b; PLAN §6 "Placement test"): "they skip
 * the lessons but stay in SRS with long intervals for light review".
 *
 * A placed item is made by reviewing a new card "easy" until its interval reaches PLACED_DAYS (three weeks),
 * as if it had been learned well over a few sessions. The simulated reviews run on their own timeline (from
 * SIM_START, since ts-fsrs rejects a zero timestamp);
 * the card's two timestamps are then moved so its last review is `now`. The rest of the card (stability,
 * difficulty, reps, interval) doesn't depend on the dates, so the result is a consistent FSRS card due about
 * three weeks from now.
 */
import { itemId, type SrsItem, type SrsItemKey } from './items';
import type { Scheduler, SrsCard } from './scheduler';

export const PLACED_DAYS = 21;
/** Safety stop for the simulation (FSRS reaches three weeks in two or three "easy" reviews). */
const MAX_REVIEWS = 8;
const SIM_START = Date.UTC(2000, 0, 1);

export function placedCard(scheduler: Scheduler, now: number): SrsCard {
  let card = scheduler.newCard(SIM_START);
  let t = SIM_START;
  for (let i = 0; i < MAX_REVIEWS; i++) {
    card = scheduler.review(card, 'easy', t);
    if (card.scheduledDays >= PLACED_DAYS) break;
    t = card.due;
  }
  const last = card.lastReview ?? t;
  return { ...card, lastReview: now, due: now + (card.due - last) };
}

/** A placed-out drill tier and mode: reviewed well, next level open. */
export function placedItem(key: SrsItemKey, scheduler: Scheduler, now: number): SrsItem {
  return {
    id: itemId(key),
    drillId: key.drillId,
    tier: key.tier,
    mode: key.mode,
    card: placedCard(scheduler, now),
    introducedAt: now,
    lastAccuracy: 1,
    unlockedNext: true,
  };
}
