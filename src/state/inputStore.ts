/**
 * Live input state: what's held, connected devices, MIDI availability, recent events
 * (ARCHITECTURE §3 "App state"). Not persisted. Written only by `src/app/wiring.ts` from MidiService.
 *
 * MIDI can fire dozens of events a second, so components subscribe with narrow selectors,
 * e.g. `useInputStore(s => s.sounding)`, and only re-render when that slice changes.
 */
import { create } from 'zustand';
import type { MidiDeviceInfo, MidiStatus, NoteEvent } from '../io/midi/types';
import type { AudioStatus } from '../io/audio/AudioService';
import { QWERTY_DEFAULT_BASE } from '../io/midi/qwerty';

export interface LoggedEvent {
  id: number;
  event: NoteEvent;
}

export const EVENT_LOG_SIZE = 40;

export interface InputState {
  midiStatus: MidiStatus;
  devices: MidiDeviceInfo[];
  /** Listening to every input (chosen, or because the remembered device isn't connected). */
  listeningToAll: boolean;
  /** MIDI outputs (M3b). */
  outputs: MidiDeviceInfo[];
  /** The chosen MIDI output is connected. */
  outputConnected: boolean;
  /** Inputs skipped while listening to all, because they're the chosen output's own port (loopback). */
  ignoredInputs: MidiDeviceInfo[];
  /** The chosen input is the chosen output's port, so what the app sends may come back in. */
  inputLoopsBack: boolean;
  /** App playback currently goes to MIDI out (chosen in Settings and connected). */
  playbackToMidi: boolean;
  held: number[];
  sounding: number[];
  latched: number[];
  sustain: boolean;
  latch: boolean;
  qwertyBase: number;
  audioStatus: AudioStatus;
  /** A MIDI note arrived while audio was still locked: show the "click to turn on sound" prompt. */
  soundBlocked: boolean;
  /** Newest first. */
  log: LoggedEvent[];
  lastChord: number[] | null;
  lastSequence: number[] | null;
  /**
   * Notes the on-screen piano should bring into view: set by a drill's play question (whole octaves
   * around the notes it needs, so the exact notes aren't given away), null otherwise.
   */
  pianoFocus: readonly [number, number] | null;
}

export interface InputActions {
  patch: (p: Partial<InputState>) => void;
  logEvent: (event: NoteEvent) => void;
  clearLog: () => void;
}

let nextId = 1;

export const useInputStore = create<InputState & InputActions>()((set) => ({
  midiStatus: 'pending',
  devices: [],
  listeningToAll: true,
  outputs: [],
  outputConnected: false,
  ignoredInputs: [],
  inputLoopsBack: false,
  playbackToMidi: false,
  held: [],
  sounding: [],
  latched: [],
  sustain: false,
  latch: false,
  qwertyBase: QWERTY_DEFAULT_BASE,
  audioStatus: 'locked',
  soundBlocked: false,
  log: [],
  lastChord: null,
  lastSequence: null,
  pianoFocus: null,
  patch: (p) => {
    set(p);
  },
  logEvent: (event) => {
    set((s) => ({
      log: [{ id: nextId++, event }, ...s.log].slice(0, EVENT_LOG_SIZE),
      ...(event.type === 'chord' ? { lastChord: event.midis } : {}),
      ...(event.type === 'sequence' ? { lastSequence: event.notes.map((n) => n.midi) } : {}),
    }));
  },
  clearLog: () => {
    set({ log: [], lastChord: null, lastSequence: null });
  },
}));
