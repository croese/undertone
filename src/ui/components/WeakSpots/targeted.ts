/**
 * A targeted drill for a weak spot (M3b): the drill narrowed to the confused pair by its generator's
 * `focus` (exercises/framework/drill.ts `focusDrill`), from the weak spot's key in a URL or practice block.
 */
import { drillById } from '../../../exercises/drills';
import { type Drill, focusDrill } from '../../../exercises/framework/drill';
import type { Confusion } from '../../../exercises/framework/types';
import { parseWeakSpotKey, type WeakSpot } from '../../../srs/weakSpots';

export interface TargetedDrill {
  drill: Drill;
  confusion: Confusion;
  /** False when the generator couldn't narrow it: the same drill and tier, practice-only. */
  narrowed: boolean;
}

export function targetedDrill(
  drillOrId: Drill | string,
  tier: number,
  key: string,
): TargetedDrill | null {
  const drill = typeof drillOrId === 'string' ? drillById(drillOrId) : drillOrId;
  const confusion = parseWeakSpotKey(key);
  if (!drill || !confusion || !drill.tiers[tier]) return null;
  try {
    return { ...focusDrill(drill, tier, confusion), confusion };
  } catch {
    return null;
  }
}

/** The targeted drill's URL: the spot's drill, tier and mode, narrowed by `focus`. */
export function targetedDrillUrl(spot: WeakSpot, questions = 10): string {
  const { drillId, tier, mode } = spot.target;
  const search = new URLSearchParams({
    mode,
    tier: String(tier),
    questions: String(questions),
    focus: spot.key,
  });
  return `/drills/${encodeURIComponent(drillId)}?${search.toString()}`;
}
