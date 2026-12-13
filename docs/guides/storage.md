# Storage (IndexedDB via Dexie)

## 1. What it does
Saves data in the browser so it survives reloads. No server. Settings (M0), and progress (M2): SRS items,
finished sessions, every answer, and mistakes. See [ARCHITECTURE §5](../ARCHITECTURE.md#5-storage-indexeddb).

## 2. How it works
- [`src/state/db.ts`](../../src/state/db.ts) defines the `undertone` database with Dexie. Version 1 has one table,
  `settings`, keyed by `id`. Version 2 (M2) adds the progress tables:
  | Table | Key, indexes | One row per |
  |---|---|---|
  | `srsItems` | `id` (`drill/tier/mode`), `drillId` | SRS item: FSRS card, unlocked-next flag |
  | `sessions` | `++id`, `itemId`, `date` | finished session: score, rating, median time |
  | `attempts` | `++id`, `sessionId`, `drillId`, `date` | answered question |
  | `mistakes` | `++id`, `sessionId`, `drillId`, `topic`, `date` | wrong answer as a confusion (`M3 → m3`) |
  (`++id` = auto-incremented key.)
- [`progressRepo.ts`](../../src/state/progressRepo.ts) is the only code that touches those tables. `saveSession`
  writes all four in **one transaction**, so a session is saved completely or not at all. `saveFocusSession` (M3b)
  saves a targeted weak-spot session the same way but without an SRS item: its `itemId` is `weak:` plus the weak
  spot's key, so `loadWeakSpotData` finds those sessions with the existing `itemId` index
  (`where('itemId').startsWith('weak:')`), and the recent mistakes with the `date` index. No schema change.
  [`progressStore`](../../src/state/progressStore.ts) loads the items at startup and calls it.
- [`dexieStorage.ts`](../../src/state/dexieStorage.ts) adapts a Dexie table to Zustand's `persist` storage
  interface. Each persisted store is one row: `{ id: 'settings', state: {...}, version: 1 }`.
- [`settingsStore.ts`](../../src/state/settingsStore.ts) uses `persist` with that storage: `partialize` saves data
  fields only, and `merge` fills missing fields from defaults, so adding a setting needs no migration.
- IndexedDB is async: the store renders with defaults first and **hydrates** a moment later. Wiring reacts to
  the change (e.g. re-selects the remembered MIDI device).

**Keeping it** (M3b). Browsers may clear a site's storage when the disk runs low, unless it's *persisted*.
[`io/storage/persistence.ts`](../../src/io/storage/persistence.ts) wraps the Storage API: `navigator.storage.persisted()`
(already kept?), `persist()` (ask; Chrome and Edge decide from how much you use the site, Firefox asks you) and
`estimate()` (bytes used). [`wiring.ts`](../../src/app/wiring.ts) asks once after the first saved session, and
Settings → Your progress shows the result. Persisted data is still deleted if you clear the site's data; backup and
restore (M4) covers that.

Inspect it: DevTools → Application → IndexedDB → undertone → settings, srsItems, sessions …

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
- New table or index: add `this.version(3).stores({ newTable: '++id, someIndex' })` (list only what changes).
  **Never edit an existing version**: users' browsers already have it. If existing rows change shape, add
  `.upgrade(tx => …)` to the new version.
- SRS card fields come from ts-fsrs; `srs/scheduler.ts` converts them to plain numbers, so a ts-fsrs upgrade that
  changes its card shape only touches that file.
- Renaming or reshaping a setting: bump `SETTINGS_VERSION` and write `migrate(old, version)`.
- Tests use `fake-indexeddb` (loaded in [`src/test/setup.ts`](../../src/test/setup.ts)); see `settingsStore.test.ts`
  and `progressStore.test.ts`. Clear the tables in `beforeEach`.

## 6. Try it yourself
- Add a `lastVisitedPage` setting and restore it on startup. Notice that no migration is needed, thanks to `merge`.
- Show "answers this week" on Home: `db.attempts.where('date').above(Date.now() - 7 * 86_400_000).count()`.
