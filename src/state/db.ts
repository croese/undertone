/**
 * The IndexedDB database (via Dexie). ARCHITECTURE §5 lists the tables.
 *
 * Schema versions only ever go up. To change the schema, add a new `this.version(n + 1).stores(...)`
 * (with an `.upgrade()` if existing rows need converting). Never edit an existing version: users'
 * browsers already have it. Only the primary key and indexed fields are declared; other fields are
 * stored as they are.
 */
import Dexie, { type EntityTable } from 'dexie';
import type { Mode } from '../exercises/framework/types';
import type { SrsRating } from '../srs/scheduler';
import type { SrsItem } from '../srs/items';

/** One row per persisted Zustand store, keyed by the store's name (e.g. "settings"). */
export interface PersistedStoreRow {
  id: string;
  state: unknown;
  version: number;
}

/** One finished drill session (M2). */
export interface SessionRow {
  id?: number;
  itemId: string;
  drillId: string;
  tier: number;
  mode: Mode;
  total: number;
  correct: number;
  baseAccuracy: number;
  rating: SrsRating;
  medianMs: number;
  date: number;
}

/** One answered question (M2). */
export interface AttemptRow {
  id?: number;
  sessionId: number;
  drillId: string;
  tier: number;
  mode: Mode;
  questionId: string;
  correct: boolean;
  ms: number;
  date: number;
}

/** One wrong answer as a confusion, expected → given (PLAN §6 "Mistake tracking"; M2). */
export interface MistakeRow {
  id?: number;
  sessionId: number;
  drillId: string;
  tier: number;
  mode: Mode;
  topic: string;
  expected: string;
  given: string;
  date: number;
}

/** One drill tier in one mode: a block of a custom set (M4b). */
export interface CustomSetEntry {
  drillId: string;
  tier: number;
  mode: Mode;
}

/** A user-made practice set (M4b): run like Practice today, one block per entry. */
export interface CustomSetRow {
  /** A random UUID, kept on export so importing a set again updates it. */
  id: string;
  name: string;
  /** Questions per block. */
  questions: number;
  entries: CustomSetEntry[];
  createdAt: number;
  updatedAt: number;
}

export class UndertoneDB extends Dexie {
  settings!: EntityTable<PersistedStoreRow, 'id'>;
  srsItems!: EntityTable<SrsItem, 'id'>;
  sessions!: EntityTable<SessionRow, 'id'>;
  attempts!: EntityTable<AttemptRow, 'id'>;
  mistakes!: EntityTable<MistakeRow, 'id'>;
  customSets!: EntityTable<CustomSetRow, 'id'>;

  constructor(name = 'undertone') {
    super(name);
    this.version(1).stores({
      settings: 'id',
    });
    // M2: progress. New tables only, so no upgrade function is needed.
    this.version(2).stores({
      srsItems: 'id, drillId',
      sessions: '++id, itemId, date',
      attempts: '++id, sessionId, drillId, date',
      mistakes: '++id, sessionId, drillId, topic, date',
    });
    // M4b: custom practice sets. A new table only, so no upgrade function is needed.
    this.version(3).stores({
      customSets: 'id',
    });
  }
}

export const db = new UndertoneDB();
