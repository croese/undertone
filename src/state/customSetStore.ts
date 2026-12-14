/**
 * Custom practice sets (M4b), in memory and in the `customSets` table (Dexie v3). Like progressStore, not a
 * `persist` store: the table is the source of truth. Loaded at startup (`app/wiring.ts`).
 *
 * Sets are the user's own content, not progress: Clear progress keeps them.
 */
import { create } from 'zustand';
import { type CustomSetRow, db } from './db';

export interface CustomSetState {
  loaded: boolean;
  /** By name. */
  sets: readonly CustomSetRow[];
  load: () => Promise<void>;
  /** Add or update a set (by id). */
  save: (set: CustomSetRow) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Add or update several sets in one transaction; returns how many were new. */
  importSets: (sets: readonly CustomSetRow[]) => Promise<{ added: number; updated: number }>;
}

const byName = (a: CustomSetRow, b: CustomSetRow) => a.name.localeCompare(b.name);

export const useCustomSetStore = create<CustomSetState>()((set, get) => ({
  loaded: false,
  sets: [],
  load: async () => {
    const sets = await db.customSets.toArray();
    set({ loaded: true, sets: sets.sort(byName) });
  },
  save: async (row) => {
    await db.customSets.put(row);
    set({ sets: [...get().sets.filter((s) => s.id !== row.id), row].sort(byName) });
  },
  remove: async (id) => {
    await db.customSets.delete(id);
    set({ sets: get().sets.filter((s) => s.id !== id) });
  },
  importSets: async (rows) => {
    await db.customSets.bulkPut([...rows]);
    const ids = new Set(get().sets.map((s) => s.id));
    const updated = rows.filter((r) => ids.has(r.id)).length;
    const incoming = new Set(rows.map((r) => r.id));
    set({ sets: [...get().sets.filter((s) => !incoming.has(s.id)), ...rows].sort(byName) });
    return { added: rows.length - updated, updated };
  },
}));

/** A new set's id. */
export function newSetId(): string {
  return crypto.randomUUID();
}
