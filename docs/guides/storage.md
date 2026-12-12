# Storage (IndexedDB via Dexie)

## 1. What it does
Saves data in the browser so it survives reloads. No server. In M0 only settings are stored; SRS state,
attempts and mistakes arrive in M2. See [ARCHITECTURE §5](../ARCHITECTURE.md#5-storage-indexeddb).

## 2. How it works
- [`src/state/db.ts`](../../src/state/db.ts) defines the `undertone` database with Dexie: version 1 has one table,
  `settings`, keyed by `id`.
- [`dexieStorage.ts`](../../src/state/dexieStorage.ts) adapts a Dexie table to Zustand's `persist` storage
  interface. Each persisted store is one row: `{ id: 'settings', state: {...}, version: 1 }`.
- [`settingsStore.ts`](../../src/state/settingsStore.ts) uses `persist` with that storage: `partialize` saves data
  fields only, and `merge` fills missing fields from defaults, so adding a setting needs no migration.
- IndexedDB is async: the store renders with defaults first and **hydrates** a moment later. Wiring reacts to
  the change (e.g. re-selects the remembered MIDI device).

Inspect it: DevTools → Application → IndexedDB → undertone → settings.

## 3. Why it's built this way
- Dexie over idb-keyval: M2 needs indexed queries ("mistakes in the last 7 days for drill X") and versioned
  migrations ([DECISIONS](../DECISIONS.md)).
- One row per store keeps store shape and DB schema decoupled.

## 4. Tools
- **IndexedDB**: the browser's transactional object store. Async, per-origin, survives reloads; the user can clear it.
- **Dexie**: `db.version(n).stores({ table: 'primaryKey, index1, index2' })` declares the schema; only keys
  and indexes are listed, other fields are stored as-is. `table.get/put/delete/where(...)`.
- **Zustand `persist`**: `name`, `storage`, `version`, `migrate`, `partialize`, `merge`; `persist.rehydrate()`.

## 5. Changing it safely
- New table: add `this.version(2).stores({ settings: 'id', attempts: '++id, drillId, date' })`. **Never edit
  version 1**: users' browsers already have it.
- Renaming or reshaping a setting: bump `SETTINGS_VERSION` and write `migrate(old, version)`.
- Tests use `fake-indexeddb` (loaded in [`src/test/setup.ts`](../../src/test/setup.ts)); see `settingsStore.test.ts`.

## 6. Try it yourself
- Add a `lastVisitedPage` setting and restore it on startup. Notice that no migration is needed, thanks to `merge`.
