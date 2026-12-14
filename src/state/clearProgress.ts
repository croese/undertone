/**
 * Clearing progress (M4b; PLAN M4 "Clear progress"). Everything happens in one transaction, then the
 * caller reloads the stores (`reloadStores` in backup.ts).
 *
 * - `clearProgress` deletes all progress: review items, sessions, answers, mistakes, opened lessons and
 *   placement results. Custom practice sets are the user's own content, not progress, so they stay. The
 *   last-backup date stays too: the backup file still exists. With `keepSettings: false`, the settings
 *   (MIDI device, sound, theme…) go as well.
 * - `resetDrill` forgets one drill: its review items, sessions, answers and mistakes.
 */
import { db as defaultDb, type UndertoneDB } from './db';
import { useLessonStore } from './lessonStore';
import { usePlacementStore } from './placementStore';
import { useProgressStore } from './progressStore';
import { useSettingsStore } from './settingsStore';

/** Rows of the settings table that are progress, not preferences. */
export const PROGRESS_ROWS = ['lessons', 'placement'] as const;
/** Rows that survive even without keeping settings. */
const ALWAYS_KEPT = ['backup'];

export async function clearProgress(
  { keepSettings }: { keepSettings: boolean },
  db: UndertoneDB = defaultDb,
): Promise<void> {
  await db.transaction(
    'rw',
    [db.settings, db.srsItems, db.sessions, db.attempts, db.mistakes],
    async () => {
      await Promise.all([
        db.srsItems.clear(),
        db.sessions.clear(),
        db.attempts.clear(),
        db.mistakes.clear(),
      ]);
      if (keepSettings) {
        await db.settings.bulkDelete([...PROGRESS_ROWS]);
      } else {
        await db.settings.where('id').noneOf(ALWAYS_KEPT).delete();
      }
    },
  );
}

/** Forget one drill: every tier and mode of it. */
export async function resetDrill(drillId: string, db: UndertoneDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.srsItems, db.sessions, db.attempts, db.mistakes], async () => {
    await db.srsItems.where('drillId').equals(drillId).delete();
    await db.sessions.filter((s) => s.drillId === drillId).delete();
    await db.attempts.where('drillId').equals(drillId).delete();
    await db.mistakes.where('drillId').equals(drillId).delete();
  });
}

/**
 * Bring the in-memory stores in line after a clear. A persisted store whose row was deleted keeps its
 * state on rehydrate, so reset it to its initial state instead (which writes a fresh, empty row).
 */
export async function resetStoresAfterClear({
  keepSettings,
}: {
  keepSettings: boolean;
}): Promise<void> {
  useLessonStore.setState(useLessonStore.getInitialState(), true);
  usePlacementStore.setState(usePlacementStore.getInitialState(), true);
  if (!keepSettings) useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  await useProgressStore.getState().load();
}
