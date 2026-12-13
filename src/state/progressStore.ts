/**
 * Progress: SRS items in memory, backed by IndexedDB (ARCHITECTURE §3 "App state", §5).
 *
 * Loaded once at startup (`app/wiring.ts` calls `load()`); pages read `items` with selectors. A finished
 * session goes through `recordSession`, which grades it (srs/items.ts), saves everything in one
 * IndexedDB transaction and updates the in-memory copy. Not a `persist` store: the tables are the
 * source of truth, and attempts are never held in memory.
 *
 * Weak spots (M3b): the last few weeks of mistakes and every targeted session are kept here too, so
 * the Weak Spots page and Practice today can rank them (srs/weakSpots.ts) without a database read.
 * `recordFocusSession` saves a targeted session: no SRS item, practice-only.
 */
import { create } from 'zustand';
import { type SessionState, summarize } from '../exercises/framework/session';
import { applySession, itemId, type SessionOutcome, type SrsItem } from '../srs/items';
import { createFsrsScheduler, type Scheduler } from '../srs/scheduler';
import { type FocusRecord, LOOKBACK_MS, type MistakeRecord } from '../srs/weakSpots';
import {
  loadItems,
  loadWeakSpotData,
  mistakesOf,
  saveFocusSession,
  saveSession,
} from './progressRepo';

export interface ProgressState {
  loaded: boolean;
  /** By item id. Replaced (not mutated) on every change, so selectors see new references. */
  items: ReadonlyMap<string, SrsItem>;
  /** Recent mistakes (the last LOOKBACK_MS at load, plus everything since), oldest first. */
  mistakes: readonly MistakeRecord[];
  /** Targeted (weak-spot) sessions. */
  focusSessions: readonly FocusRecord[];
  /** Created on first use (ts-fsrs builds it asynchronously); tests can set their own. */
  scheduler: Promise<Scheduler> | null;
  load: (now?: number) => Promise<void>;
  /** Grade and save a finished session. */
  recordSession: (session: SessionState, now?: number) => Promise<SessionOutcome>;
  /** Save a finished targeted session for the weak spot `key` (no SRS grade). */
  recordFocusSession: (session: SessionState, key: string, now?: number) => Promise<void>;
}

export const useProgressStore = create<ProgressState>()((set, get) => ({
  loaded: false,
  items: new Map(),
  mistakes: [],
  focusSessions: [],
  scheduler: null,
  load: async (now = Date.now()) => {
    const [items, weak] = await Promise.all([loadItems(), loadWeakSpotData(now - LOOKBACK_MS)]);
    set({
      loaded: true,
      items: new Map(items.map((i) => [i.id, i])),
      mistakes: weak.mistakes,
      focusSessions: weak.focus,
    });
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
    set({
      items: next,
      mistakes: [...get().mistakes, ...mistakesOf(summary, session.records, now)],
    });
    return outcome;
  },
  recordFocusSession: async (session, key, now = Date.now()) => {
    const summary = summarize(session);
    await saveFocusSession(key, summary, session.records, now);
    set({
      mistakes: [...get().mistakes, ...mistakesOf(summary, session.records, now)],
      focusSessions: [...get().focusSessions, { key, accuracy: summary.baseAccuracy, date: now }],
    });
  },
}));
