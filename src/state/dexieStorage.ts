/**
 * Adapter so Zustand's `persist` middleware can save to IndexedDB (via Dexie) instead of
 * localStorage. It stores the state object directly (no JSON string), so it's readable in DevTools →
 * Application → IndexedDB.
 *
 * IndexedDB is asynchronous, so persisted stores start with their defaults and fill in a moment later
 * ("hydration"). Components that care can check `useSettingsStore.persist.hasHydrated()`.
 */
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import type { EntityTable } from 'dexie';
import type { PersistedStoreRow } from './db';

export function dexieStorage<S>(table: EntityTable<PersistedStoreRow, 'id'>): PersistStorage<S> {
  return {
    async getItem(name) {
      const row = await table.get(name);
      if (!row) return null;
      return { state: row.state as S, version: row.version };
    },
    async setItem(name, value: StorageValue<S>) {
      await table.put({ id: name, state: value.state, version: value.version ?? 0 });
    },
    async removeItem(name) {
      await table.delete(name);
    },
  };
}
