/** The current weak spots, ranked (srs/weakSpots.ts), from the progress store's recent mistakes. */
import { useMemo } from 'react';
import { findWeakSpots, type WeakSpot } from '../srs/weakSpots';
import { useProgressStore } from '../state/progressStore';
import { useNow } from './useNow';

export function useWeakSpots(): WeakSpot[] {
  const mistakes = useProgressStore((s) => s.mistakes);
  const focus = useProgressStore((s) => s.focusSessions);
  const now = useNow();
  return useMemo(() => findWeakSpots(mistakes, focus, now), [mistakes, focus, now]);
}
