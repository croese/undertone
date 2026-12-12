/**
 * The musical key the app is working in (M1 review): chosen in the Sandbox, or auto-detected from
 * recent playing. Shared so every display spells notes the same way: the Live Namer and the dock's
 * "Playing:" line both show D♯–F𝄪–A♯ in g♯ minor.
 *
 * Not persisted. `detected` is written only by `app/wiring.ts` (from MidiService note-ons through a
 * KeyTracker); `chosen` is set by the Sandbox's key selector.
 */
import { create } from 'zustand';
import { C_MAJOR, type KeyContext } from '../engine/key';

export interface KeyState {
  /** The user's choice, or null for "Auto". */
  chosen: KeyContext | null;
  /** KeyTracker's current guess, or null until it's confident. */
  detected: KeyContext | null;
  setChosen: (key: KeyContext | null) => void;
  setDetected: (key: KeyContext | null) => void;
}

export const useKeyStore = create<KeyState>()((set) => ({
  chosen: null,
  detected: null,
  setChosen: (chosen) => {
    set({ chosen });
  },
  setDetected: (detected) => {
    set({ detected });
  },
}));

/** The key in effect: the choice, else the detected key, else C major (PLAN §5 default). */
export function selectCurrentKey(s: Pick<KeyState, 'chosen' | 'detected'>): KeyContext {
  return s.chosen ?? s.detected ?? C_MAJOR;
}
