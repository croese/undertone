import { drillById } from '../../../exercises/drills';
import type { PracticeBlock } from '../../../srs/practice';
import { parseWeakSpotKey } from '../../../srs/weakSpots';
import { MODE_INFO } from '../Drill/modes';
import { pairLabel } from '../WeakSpots/weakSpotText';

/** "Weak spot M3 / m3: Intervals · Hear · level 2" */
export function blockTitle(b: Pick<PracticeBlock, 'drillId' | 'tier' | 'mode' | 'focus'>): string {
  const drill = drillById(b.drillId);
  const tier = drill?.tiers[b.tier];
  const confusion = b.focus ? parseWeakSpotKey(b.focus) : null;
  const weak = confusion
    ? `Weak spot ${pairLabel({ topic: confusion.topic, pair: [confusion.expected, confusion.given] })}: `
    : '';
  return `${weak}${drill?.title ?? b.drillId} · ${MODE_INFO[b.mode].name}${tier ? ` · level ${String(b.tier + 1)}` : ''}`;
}
