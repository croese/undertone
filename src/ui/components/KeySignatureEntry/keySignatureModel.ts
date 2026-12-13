/**
 * KeySignatureEntry's state and input handling, kept pure so it's tested directly.
 *
 * Keys: letters A–G place an accidental of the current type where that letter goes in a key signature
 * for this clef. `#` switches to sharps and `-` to flats. `b` is a letter too, except as the first key
 * of an empty signature in sharp mode, where it means "flats": so "b b e" is B♭ E♭, and
 * "# f c g d a e b" ends with B♯. Backspace removes the last accidental. Clicks place one on the line
 * or space hit.
 */
import { keyFromSignature } from '../../../engine/key';
import { type Clef, keySignatureLayout, pitchAtPosition } from '../../../engine/notation';
import type { Letter } from '../../../engine/pitch';
import type { PlacedAccidental } from '../../../exercises/framework/types';

export type AccidentalType = 1 | -1;

export interface KeySignatureState {
  accidentals: PlacedAccidental[];
  type: AccidentalType;
  /** `#`, `-` or a starting `b` was just pressed: the next key is a letter, even "b". */
  prefixed: boolean;
}

export const initialKeySignature: KeySignatureState = { accidentals: [], type: 1, prefixed: false };

/** Positions lower and higher than this are off any sensible key signature (and the click target). */
export const POSITION_RANGE = [-6, 8] as const;

/** Where `letter` goes in a key signature of this type and clef (the standard pattern). */
export function standardPosition(letter: Letter, type: AccidentalType, clef: Clef): number {
  const full = keySignatureLayout(keyFromSignature(7 * type, 'major'), clef);
  const found = full.find((a) => a.letter === letter);
  if (!found) throw new Error(`No ${letter} in a key signature`);
  return found.position;
}

export function place(
  s: KeySignatureState,
  position: number,
  max: number,
  type: AccidentalType = s.type,
): KeySignatureState {
  if (s.accidentals.length >= max) return { ...s, prefixed: false };
  const clamped = Math.min(POSITION_RANGE[1], Math.max(POSITION_RANGE[0], position));
  return {
    accidentals: [...s.accidentals, { position: clamped, accidental: type }],
    type,
    prefixed: false,
  };
}

export function removeLast(s: KeySignatureState): KeySignatureState {
  return { ...s, accidentals: s.accidentals.slice(0, -1), prefixed: false };
}

/** Handle a key press; null means the key isn't ours (let it through). */
export function keySignatureKey(
  s: KeySignatureState,
  key: string,
  clef: Clef,
  max: number,
): KeySignatureState | null {
  if (key === '#' || key === '=' || key === '+') return { ...s, type: 1, prefixed: true };
  const startsFlats = key === 'b' && !s.prefixed && s.type > 0 && s.accidentals.length === 0;
  if (key === '-' || startsFlats) return { ...s, type: -1, prefixed: true };
  if (/^[a-gA-G]$/.test(key)) {
    const letter = key.toUpperCase() as Letter;
    return place(s, standardPosition(letter, s.type, clef), max);
  }
  if (key === 'Backspace' || key === 'Delete') return removeLast(s);
  if (key === 'Escape') return { ...s, prefixed: false };
  return null;
}

/** "F♯ on the 5th line" style text for screen readers and the help line. */
export function describeAccidentals(accidentals: readonly PlacedAccidental[], clef: Clef): string {
  if (accidentals.length === 0) return 'No accidentals yet.';
  return accidentals
    .map((a) => `${pitchAtPosition(a.position, clef).letter}${a.accidental > 0 ? '♯' : '♭'}`)
    .join(' ');
}
