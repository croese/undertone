# Storage (IndexedDB via Dexie)

## 1. What it does
Saves data in the browser so it survives reloads. No server. Settings (M0), and progress (M2): SRS items,
finished sessions, every answer, and mistakes. Backup and restore (M4) move it all through a JSON file. See [ARCHITECTURE §5](../ARCHITECTURE.md#5-storage-indexeddb).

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
  Version 3 (M4b) adds `customSets` (key `id`, a UUID): the user's practice sets, read and written only by
  [`customSetStore`](../../src/state/customSetStore.ts).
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

### Backup and restore
[`state/backup.ts`](../../src/state/backup.ts) (M4), used by Settings → Backup:
- `exportBackup` reads every table in one read transaction into
  `{ app: 'undertone', kind: 'backup', formatVersion: 1, dbVersion, exportedAt, tables: { settings, srsItems, … } }`.
  All values are plain JSON (SRS cards are numbers), so `JSON.stringify` is enough.
- `parseBackup` checks the file with a zod schema and refuses one from a newer `formatVersion` or Dexie
  `dbVersion`. Older is fine: schema versions only add. Errors are `BackupError`s with a message for the user.
- `restoreBackup(file, mode)` writes in **one read-write transaction**, so a failure changes nothing.
  *Replace* clears every table and adds the file's rows (ids kept). *Merge*: SRS items keep the copy reviewed most
  recently; sessions are matched on item, date, drill, mode and tier, and new ones get new ids, with their
  attempts and mistakes re-pointed (children of skipped sessions are skipped, so merging twice adds nothing);
  settings rows keep this browser's `settings` and `backup`, join the `lessons` opened maps and the `placement`
  placed lessons (the later result is kept as the last one), and add missing rows. Custom sets (M4b) merge by
  id: the copy changed most recently wins. A file from before v3 has no `customSets`; it reads as none.
- `reloadStores` then calls `persist.rehydrate()` on the persisted stores and `progressStore.load()`. After a
  replace, a store whose row the file didn't have is reset to its initial state (rehydrating would keep it).
- `backupStore` remembers the last backup (download, or the restored file's date); Home shows a reminder when
  there's progress and no backup for 30 days (`backupIsDue`).

### Clearing progress
[`state/clearProgress.ts`](../../src/state/clearProgress.ts) (M4b), used by Settings → Clear progress and each
drill page's "Reset this drill":
- `clearProgress({ keepSettings })` empties the progress tables in one transaction. It also deletes the
  `lessons` and `placement` rows of `settings` (`PROGRESS_ROWS`). Without `keepSettings`, every settings row goes
  except `backup`. Custom sets are kept: they're your content, not progress.
- `resetStoresAfterClear` resets the persisted stores to `getInitialState()`. Rehydrating isn't enough: a
  `persist` store whose row is missing keeps its in-memory state. It then reloads `progressStore`.
- `resetDrill(drillId)` deletes one drill's items, sessions, attempts and mistakes.

**A new table** must be added to `BackupTables`, the zod schema, and both restore modes (decide how it merges).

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
- Backups: a schema change (new `db.version`) makes old backups older, which is fine; never make `parseBackup`
  accept rows it can't write. Changing the file layout itself bumps `BACKUP_FORMAT_VERSION`.
- Tests use `fake-indexeddb` (loaded in [`src/test/setup.ts`](../../src/test/setup.ts)); see `settingsStore.test.ts`
  and `progressStore.test.ts`. Clear the tables in `beforeEach`.

## 6. Try it yourself
- Add a `lastVisitedPage` setting and restore it on startup. Notice that no migration is needed, thanks to `merge`.
- Show "answers this week" on Home: `db.attempts.where('date').above(Date.now() - 7 * 86_400_000).count()`.
