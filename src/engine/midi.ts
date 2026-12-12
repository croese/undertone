/**
 * MIDI note numbers → display helpers.
 *
 * Part of the pure engine (no React, no DOM). This is the minimal piece M0 needs to label keys and the
 * MIDI monitor. Real spelling (D♯ vs E♭ by key and chord context) arrives in M1 in `pitch.ts` and
 * `spelling.ts` (PLAN §5). Until then names use sharps, the usual default when there's no context.
 *
 * Octaves follow scientific pitch notation, as the book does: middle C = C4 = MIDI 60.
 */

export const MIDDLE_C = 60;
export const MIDI_MIN = 0;
export const MIDI_MAX = 127;
/** The 88-key piano range: A0 (21) to C8 (108). */
export const PIANO_LOWEST = 21;
export const PIANO_HIGHEST = 108;

const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

/** Pitch class 0–11 (C = 0). Works for any integer, including negatives. */
export function pitchClassOf(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

/** Scientific-pitch octave: MIDI 60 → 4, MIDI 59 → 3 (B3 sits just below middle C). */
export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(pitchClassOf(midi));
}

/** Sharp-spelled name with octave, e.g. 61 → "C♯4". */
export function midiToSharpName(midi: number): string {
  // pitchClassOf always returns 0–11, so the lookup can't miss (the cast drops `undefined`).
  return `${SHARP_NAMES[pitchClassOf(midi)] as string}${octaveOf(midi)}`;
}

export function isValidMidiNote(n: number): boolean {
  return Number.isInteger(n) && n >= MIDI_MIN && n <= MIDI_MAX;
}

export interface MiddleCCheck {
  /** The note matches middle C exactly. */
  isMiddleC: boolean;
  /** Same letter as middle C (a C) but in another octave. */
  isC: boolean;
  /** Whole octaves away from middle C (rounded toward the nearest), e.g. -1 for C3. */
  octaveOffset: number;
  /** Semitones from middle C (signed). */
  semitones: number;
}

/**
 * Settings page sanity check: "Press middle C". Some manufacturers label MIDI 60 as "C3", so a user
 * whose keyboard is shifted (KeyStep octave buttons) sees how far off they are. PLAN §5.
 */
export function checkMiddleC(midi: number): MiddleCCheck {
  const semitones = midi - MIDDLE_C;
  return {
    isMiddleC: semitones === 0,
    isC: pitchClassOf(midi) === 0,
    octaveOffset: Math.round(semitones / 12),
    semitones,
  };
}
