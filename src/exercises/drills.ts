/**
 * The built-in drills: every JSON file in `src/content/drills/`, validated at startup (PLAN §6).
 *
 * Vite bundles the files (`import.meta.glob`, eager), so there's no fetch. An invalid file throws with
 * the file name and the problem; `drills.test.ts` loads them all, so that happens in CI, not in use.
 */
import { type Drill, loadDrills } from './framework/drill';
import { GENERATORS } from './registry';

const files = import.meta.glob<{ default: unknown }>('../content/drills/*.json', { eager: true });

export const DRILLS: readonly Drill[] = loadDrills(
  Object.entries(files).map(([path, mod]) => ({
    source: path.replace('../content/drills/', ''),
    raw: mod.default,
  })),
  GENERATORS,
);

const BY_ID = new Map(DRILLS.map((d) => [d.id, d]));

export function drillById(id: string): Drill | undefined {
  return BY_ID.get(id);
}
