/**
 * Progress: SRS items in memory, backed by IndexedDB (ARCHITECTURE §3 "App state", §5).
 *
 * Loaded once at startup (`app/wiring.ts` calls `load()`); pages read `items` with selectors. A finished
 * session goes through `recordSession`, which grades it (srs/items.ts), saves everything in one
 * IndexedDB transaction and updates the in-memory copy. Not a `persist` store: the tables are the
 * source of truth, and attempts/mistakes are never all held in memory.
 */
import { create } from 'zustand';
import { type SessionState, summarize } from '../exercises/framework/session';
import { applySession, itemId, type SessionOutcome, type SrsItem } from '../srs/items';
import { createFsrsScheduler, type Scheduler } from '../srs/scheduler';
import { loadItems, saveSession } from './progressRepo';

export interface ProgressState {
  loaded: boolean;
  /** By item id. Replaced (not mutated) on every change, so selectors see new references. */
  items: ReadonlyMap<string, SrsItem>;
  /** Created on first use (ts-fsrs builds it asynchronously); tests can set their own. */
  scheduler: Promise<Scheduler> | null;
  load: () => Promise<void>;
  /** Grade and save a finished session. */
  recordSession: (session: SessionState, now?: number) => Promise<SessionOutcome>;
}

export const useProgressStore = create<ProgressState>()((set, get) => ({
  loaded: false,
  items: new Map(),
  scheduler: null,
  load: async () => {
    const items = await loadItems();
    set({ loaded: true, items: new Map(items.map((i) => [i.id, i])) });
  },
  recordSession: async (session, now = Date.now()) => {
    const summary = summarize(session);
    let pending = get().scheduler;
    if (!pending) {
      pending = createFsrsScheduler();
      set({ scheduler: pending });
    }
    const scheduler = await pending;
    const existing = get().items.get(itemId(summary));
    const outcome = applySession(existing, summary, scheduler, now);
    await saveSession(outcome, summary, session.records, now);
    const next = new Map(get().items);
    next.set(outcome.item.id, outcome.item);
    set({ items: next });
    return outcome;
  },
}));
