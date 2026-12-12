/**
 * The one note-event stream every input device feeds (ARCHITECTURE §2, §3).
 *
 * MIDI hardware, the on-screen piano and the computer keyboard all produce these events, so nothing
 * downstream needs to know which device was used. Times are `performance.now()` milliseconds (the same
 * clock Web MIDI uses for `MIDIMessageEvent.timeStamp`).
 */

export type InputSource = 'midi' | 'onscreen' | 'qwerty';

export type NoteEvent =
  | { type: 'noteOn'; midi: number; velocity: number; time: number; source: InputSource }
  | { type: 'noteOff'; midi: number; time: number; source: InputSource }
  /** Sustain pedal (CC64) went down/up. Notes keep sounding while it's down. */
  | { type: 'sustain'; down: boolean; time: number; source: InputSource }
  /** From chord capture (on release / on hold) or a latch-mode Submit. Sorted low → high. */
  | { type: 'chord'; midis: number[]; time: number; source: InputSource }
  /** From sequence capture: ordered note-ons, emitted after a pause. */
  | { type: 'sequence'; notes: { midi: number; time: number }[]; source: InputSource };

export type NoteEventListener = (event: NoteEvent) => void;

export type CaptureMode = 'release' | 'hold';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
}

/**
 * - `unsupported`: the browser has no Web MIDI (Safari).
 * - `pending`: waiting on the permission prompt.
 * - `denied`: the user (or a policy) refused access, or the request failed.
 * - `ready`: access granted (there may still be zero devices).
 */
export type MidiStatus = 'unsupported' | 'pending' | 'denied' | 'ready';

/** Snapshot of what's held/sounding, for the input store. */
export interface HeldSnapshot {
  /** Keys physically down right now. */
  held: number[];
  /** Notes still sounding: held keys plus keys released while the sustain pedal is down. */
  sounding: number[];
  /** Notes toggled on in latch mode (a subset of `held`). */
  latched: number[];
  sustain: boolean;
}

/** Timer functions injected so capture logic can be tested with fake timers or none at all. */
export interface Timers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
}

export const browserTimers: Timers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => {
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
  now: () => performance.now(),
};
