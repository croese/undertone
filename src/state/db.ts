/**
 * The IndexedDB database (via Dexie). ARCHITECTURE §5 lists the planned tables.
 *
 * Schema versions only ever go up. To change the schema, add a new `this.version(n + 1).stores(...)`
 * (with an `.upgrade()` if existing rows need converting). Never edit an existing version: users'
 * browsers already have it. M0 only needs `settings`; M2 adds srsItems, attempts and mistakes.
 */
import Dexie, { type EntityTable } from 'dexie';

/** One row per persisted Zustand store, keyed by the store's name (e.g. "settings"). */
export interface PersistedStoreRow {
  id: string;
  state: unknown;
  version: number;
}

export class UndertoneDB extends Dexie {
  settings!: EntityTable<PersistedStoreRow, 'id'>;

  constructor(name = 'undertone') {
    super(name);
    this.version(1).stores({
      // Only the primary key (and any indexed fields) are declared; other fields are stored as-is.
      settings: 'id',
    });
  }
}

export const db = new UndertoneDB();
