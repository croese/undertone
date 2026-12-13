/**
 * User settings, persisted to IndexedDB (ARCHITECTURE §3 "App state", §5 `settings`).
 *
 * Only plain data lives here. Services read settings through `src/app/wiring.ts`, which subscribes to
 * this store and pushes changes into MidiService/AudioService.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CaptureMode } from '../io/midi/types';
import { db } from './db';
import { dexieStorage } from './dexieStorage';

export type ThemeSetting = 'system' | 'light' | 'dark';

export interface SettingsState {
  /** `null` = listen to all MIDI inputs. */
  midiInputId: string | null;
  /** "Play sound for my keyboard": echo note input to the built-in piano. */
  playInputSound: boolean;
  captureMode: CaptureMode;
  holdMs: number;
  qwertyEnabled: boolean;
  showQwertyLabels: boolean;
  theme: ThemeSetting;
  /** Length of a "Practice today" session (M2). */
  practiceMinutes: number;
}

export interface SettingsActions {
  set: (patch: Partial<SettingsState>) => void;
  reset: () => void;
}

export const DEFAULT_SETTINGS: SettingsState = {
  midiInputId: null,
  playInputSound: true,
  captureMode: 'release',
  holdMs: 300,
  qwertyEnabled: true,
  showQwertyLabels: true,
  theme: 'system',
  practiceMinutes: 15,
};

/** Bump when SettingsState changes shape, and handle the old shape in `migrate`. */
const SETTINGS_VERSION = 1;

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => {
        set(patch);
      },
      reset: () => {
        set(DEFAULT_SETTINGS);
      },
    }),
    {
      name: 'settings',
      version: SETTINGS_VERSION,
      storage: dexieStorage<Partial<SettingsState>>(db.settings),
      // Persist data only, never the action functions.
      partialize: (s): SettingsState => ({
        midiInputId: s.midiInputId,
        playInputSound: s.playInputSound,
        captureMode: s.captureMode,
        holdMs: s.holdMs,
        qwertyEnabled: s.qwertyEnabled,
        showQwertyLabels: s.showQwertyLabels,
        theme: s.theme,
        practiceMinutes: s.practiceMinutes,
      }),
      // Unknown or missing fields fall back to defaults, so adding a setting needs no migration.
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<SettingsState>) }),
    },
  ),
);
