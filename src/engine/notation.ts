/**
 * Notation rules for drawing and entering notes on a staff (PLAN §1 "notation is an equal partner",
 * book ch. 1). Pure: the Staff component asks these questions, then draws.
 *
 * Positions count diatonic steps from the staff's middle line: 0 = middle line, +1 = the space above,
 * +4 = top line, -4 = bottom line. Lines are even, spaces odd.
 */

import { type KeyContext, signatureAccidental, signatureCount } from './key';
import { accidentalSymbol, type Pitch, pitchAtStep, pitchToMidi, staffStep } from './pitch';

export type Clef = 'treble' | 'bass' | 'alto' | 'tenor';

export const CLEFS: readonly Clef[] = ['treble', 'bass', 'alto', 'tenor'];

/** The pitch on each clef's middle line (book ch. 1.2): treble B4, bass D3, alto C4, tenor A3. */
const MIDDLE_LINE: Record<Clef, Pitch> = {
  treble: { letter: 'B', accidental: 0, octave: 4 },
  bass: { letter: 'D', accidental: 0, octave: 3 },
  alto: { letter: 'C', accidental: 0, octave: 4 },
  tenor: { letter: 'A', accidental: 0, octave: 3 },
};

/** Two ledger lines above and below: the range the staff entry offers without scrolling. */
export const LEDGER_LIMIT = 2;

export function staffPosition(p: Pitch, clef: Clef): number {
  return staffStep(p) - staffStep(MIDDLE_LINE[clef]);
}

/**
 * The note at a staff position, with the accidental the key signature gives it (clicking the B line in
 * F major enters B♭).
 */
export function pitchAtPosition(position: number, clef: Clef, key?: KeyContext): Pitch {
  const natural = pitchAtStep(staffStep(MIDDLE_LINE[clef]) + position);
  const accidental = key ? signatureAccidental(signatureCount(key), natural.letter) : 0;
  return { ...natural, accidental };
}

export function ledgerLinesFor(p: Pitch, clef: Clef): number {
  const pos = staffPosition(p, clef);
  if (Math.abs(pos) <= 5) return 0;
  return Math.floor((Math.abs(pos) - 4) / 2);
}

/** Lowest and highest natural notes with at most `LEDGER_LIMIT` ledger lines. */
export function clefRange(clef: Clef): [Pitch, Pitch] {
  const reach = 4 + 2 * LEDGER_LIMIT;
  return [pitchAtPosition(-reach, clef), pitchAtPosition(reach, clef)];
}

/**
 * The accidental to print before each note, or null. A note shows an accidental when it differs from the
 * key signature for its letter (a natural sign if the key would alter it). One chord = one moment, so
 * each note is judged on its own (no carrying through a measure yet; that arrives with rhythm in M5).
 */
export function displayedAccidentals(
  pitches: readonly Pitch[],
  key?: KeyContext,
): (string | null)[] {
  const count = key ? signatureCount(key) : 0;
  return pitches.map((p) => {
    if (p.accidental === signatureAccidental(count, p.letter)) return null;
    return p.accidental === 0 ? '♮' : accidentalSymbol(p.accidental);
  });
}

/** Lowest first: by staff position, then by sound (C♮ before C♯ on the same line). */
export function sortForStaff(pitches: readonly Pitch[]): Pitch[] {
  return [...pitches].sort(
    (a, b) => staffStep(a) - staffStep(b) || pitchToMidi(a) - pitchToMidi(b),
  );
}

/**
 * Grand staff split: middle C (C4, by staff position) and above → treble, the rest → bass. Each part
 * comes back lowest first.
 */
export function splitGrandStaff(pitches: readonly Pitch[]): { treble: Pitch[]; bass: Pitch[] } {
  const middleC = staffStep({ letter: 'C', accidental: 0, octave: 4 });
  const sorted = sortForStaff(pitches);
  return {
    treble: sorted.filter((p) => staffStep(p) >= middleC),
    bass: sorted.filter((p) => staffStep(p) < middleC),
  };
}
