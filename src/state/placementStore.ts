/**
 * Placement test results (M4b; PLAN §6 "Placement test"). Persisted in the `settings` table under the row
 * "placement", like the lesson store, so no schema change; backups include it, and Clear progress deletes it.
 *
 * `placed` lessons count as done on the course map ("Placed out"). Their drills were seeded into the
 * review schedule by `progressStore.recordPlacement` when the test finished.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from './db';
import { dexieStorage } from './dexieStorage';

export interface PlacementResult {
  /** When the test was finished (ms). */
  at: number;
  /** Lesson ids passed. */
  placed: string[];
  /** The chapter where the test stopped, or null if it went through every chapter. */
  stoppedAt: number | null;
}

export interface PlacementState {
  /** The latest result, or null if the test was never finished here. */
  last: PlacementResult | null;
  /** Every lesson placed out of, over all attempts (a later attempt only adds). */
  placed: readonly string[];
  record: (result: PlacementResult) => void;
}

type Persisted = Pick<PlacementState, 'last' | 'placed'>;

export const usePlacementStore = create<PlacementState>()(
  persist(
    (set, get) => ({
      last: null,
      placed: [],
      record: (result) => {
        set({ last: result, placed: [...new Set([...get().placed, ...result.placed])] });
      },
    }),
    {
      name: 'placement',
      version: 1,
      storage: dexieStorage<Persisted>(db.settings),
      partialize: (s) => ({ last: s.last, placed: s.placed }),
    },
  ),
);
