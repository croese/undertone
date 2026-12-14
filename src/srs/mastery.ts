/**
 * How well a drill is known, for the course map (M4; DECISIONS.md "M4 decisions"). Read from FSRS memory
 * strength, so it rises with spaced success and fades if you stop:
 *
 * - **new**: never practised;
 * - **learning**: practised, but the next review is less than a week away;
 * - **familiar**: the scheduler waits at least `FAMILIAR_DAYS` before the next review;
 * - **mastered**: stability of at least `MASTERED_STABILITY` days (FSRS: the days until recall drops to
 *   90%), i.e. you would very likely still know it three weeks from now.
 *
 * A drill has one SRS item per tier and mode; its level is the best of them (knowing it well in one mode
 * counts; the map's detail line says which). A chapter's mastery is the share of its drills mastered.
 */
import type { SrsItem } from './items';

export type MasteryLevel = 'new' | 'learning' | 'familiar' | 'mastered';

export const FAMILIAR_DAYS = 7;
export const MASTERED_STABILITY = 21;

const RANK: Record<MasteryLevel, number> = { new: 0, learning: 1, familiar: 2, mastered: 3 };

export function itemLevel(item: SrsItem): MasteryLevel {
  if (item.card.reps === 0) return 'new';
  if (item.card.stability >= MASTERED_STABILITY) return 'mastered';
  if (item.card.scheduledDays >= FAMILIAR_DAYS) return 'familiar';
  return 'learning';
}

export function bestLevel(levels: readonly MasteryLevel[]): MasteryLevel {
  return levels.reduce<MasteryLevel>((best, l) => (RANK[l] > RANK[best] ? l : best), 'new');
}

export interface DrillMastery {
  level: MasteryLevel;
  /** The item that gives the level (null if new). */
  best: SrsItem | null;
}

export function drillMastery(drillId: string, items: Iterable<SrsItem>): DrillMastery {
  let best: SrsItem | null = null;
  for (const item of items) {
    if (item.drillId !== drillId) continue;
    if (!best || RANK[itemLevel(item)] > RANK[itemLevel(best)]) best = item;
  }
  return { level: best ? itemLevel(best) : 'new', best };
}

/** Share (0–1) of these drills mastered; 0 for none. */
export function masteredShare(levels: readonly MasteryLevel[]): number {
  if (levels.length === 0) return 0;
  return levels.filter((l) => l === 'mastered').length / levels.length;
}

export const MASTERY_LABEL: Record<MasteryLevel, string> = {
  new: 'New',
  learning: 'Learning',
  familiar: 'Familiar',
  mastered: 'Mastered',
};
