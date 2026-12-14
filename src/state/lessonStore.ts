/**
 * Which lessons have been opened, and when first (M4). Persisted in the `settings` table under the row
 * "lessons", like the settings store, so no schema change; backups include it.
 *
 * A lesson is *started* once opened and *done* once its try-it drill is finished; "done" comes from the
 * saved try-it sessions (progressStore `lessonRecords`), not from here.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from './db';
import { dexieStorage } from './dexieStorage';

export interface LessonState {
  /** Lesson id → when it was first opened (ms). */
  opened: Readonly<Record<string, number>>;
  markOpened: (lessonId: string, now?: number) => void;
}

export const useLessonStore = create<LessonState>()(
  persist(
    (set, get) => ({
      opened: {},
      markOpened: (lessonId, now = Date.now()) => {
        if (get().opened[lessonId] !== undefined) return;
        set({ opened: { ...get().opened, [lessonId]: now } });
      },
    }),
    {
      name: 'lessons',
      version: 1,
      storage: dexieStorage<{ opened: Record<string, number> }>(db.settings),
      partialize: (s) => ({ opened: s.opened }),
    },
  ),
);
