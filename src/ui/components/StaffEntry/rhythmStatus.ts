/**
 * The bar-filling line under a rhythm being written (M5b): how many beats are written of how many the bars
 * hold. Only the count: whether the rhythm is written *clearly* is what the drills check, so it isn't
 * given away while writing.
 */
import {
  barTicks,
  beatTicksOf,
  eventsTicks,
  type RhythmEvent,
  type TimeSignature,
} from '../../../engine/rhythm';
import { formatBeats } from '../../../exercises/generators/noteValue';

export interface RhythmStatus {
  text: string;
  state: 'short' | 'full' | 'over';
}

export function rhythmStatus(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  bars = 1,
): RhythmStatus {
  const beat = beatTicksOf(ts);
  const written = eventsTicks(events, ts) / beat;
  const needed = (barTicks(ts) * bars) / beat;
  const beats = (n: number) => `${formatBeats(n)} ${n <= 1 ? 'beat' : 'beats'}`;
  const of = `${formatBeats(written)} of ${beats(needed)}${bars > 1 ? ` (${String(bars)} bars)` : ''}`;
  if (Math.abs(written - needed) < 1e-9) return { text: `${of}: full.`, state: 'full' };
  if (written > needed) {
    return { text: `${of}: ${beats(written - needed)} too many.`, state: 'over' };
  }
  return { text: `${of} written.`, state: 'short' };
}
