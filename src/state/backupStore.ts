/**
 * When the last backup was made (M4), for the "Last backup: …" reminder. Persisted in the `settings` table
 * under the row "backup". Set after a download, and after a restore to the restored file's date.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { db } from './db';
import { dexieStorage } from './dexieStorage';

export interface BackupState {
  /** ms, or null if no backup was ever made here. */
  lastBackupAt: number | null;
  noteBackup: (at: number) => void;
}

export const useBackupStore = create<BackupState>()(
  persist(
    (set, get) => ({
      lastBackupAt: null,
      noteBackup: (at) => {
        const last = get().lastBackupAt;
        if (last === null || at > last) set({ lastBackupAt: at });
      },
    }),
    {
      name: 'backup',
      version: 1,
      storage: dexieStorage<{ lastBackupAt: number | null }>(db.settings),
      partialize: (s) => ({ lastBackupAt: s.lastBackupAt }),
    },
  ),
);
