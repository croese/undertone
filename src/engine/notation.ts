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
 * Which way the stems go for one voice on a staff (a note alone, or a beamed group): the note farthest from the
 * middle line decides. Above the middle line, or on it, stems go down; below it, up. When the farthest notes
 * above and below are equally far, down (Gould, *Behind Bars*: the usual choice). `positions` are staff
 * positions (`staffPosition`: 0 is the middle line, + is higher).
 */
export function stemDirection(positions: readonly number[]): 'up' | 'down' {
  if (positions.length === 0) return 'up';
  const highest = Math.max(...positions);
  const lowest = Math.min(...positions);
  return highest >= -lowest ? 'down' : 'up';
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
 * each note is judged on its own, with one courtesy rule (M6c): when the chord before (`previous`) had
 * the same line or space with another accidental, the note shows its own, so G♯2 then G2 prints G♮2.
 * On a staff without bar lines, `previous` is `latestPitches` of every column before.
 */
export function displayedAccidentals(
  pitches: readonly Pitch[],
  key?: KeyContext,
  previous: readonly Pitch[] = [],
): (string | null)[] {
  const count = key ? signatureCount(key) : 0;
  return pitches.map((p) => {
    const altered = previous.some(
      (q) => q.letter === p.letter && q.octave === p.octave && q.accidental !== p.accidental,
    );
    if (p.accidental === signatureAccidental(count, p.letter) && !altered) return null;
    return p.accidental === 0 ? '♮' : accidentalSymbol(p.accidental);
  });
}

/** The last pitches heard on each line and space, for `displayedAccidentals` on a staff without bar lines. */
export function latestPitches(columns: readonly (readonly Pitch[])[]): Pitch[] {
  const latest = new Map<number, Pitch[]>();
  for (const pitches of columns) {
    const byStep = new Map<number, Pitch[]>();
    for (const p of pitches) byStep.set(staffStep(p), [...(byStep.get(staffStep(p)) ?? []), p]);
    for (const [step, ps] of byStep) latest.set(step, ps);
  }
  return [...latest.values()].flat();
}

/**
 * The accidentals to print in music with bar lines, column by column, by the usual rule: one lasts for its line or space
 * until the bar ends. A sign is printed when a note differs from what's in force there: the last sign in this bar, or
 * else the key signature. `barStarts`: the columns that begin a bar.
 */
export function barAccidentals(
  columns: readonly (readonly Pitch[])[],
  barStarts: ReadonlySet<number>,
  key?: KeyContext,
): (string | null)[][] {
  const count = key ? signatureCount(key) : 0;
  const inForce = new Map<string, number>();
  return columns.map((pitches, i) => {
    if (barStarts.has(i)) inForce.clear();
    return pitches.map((p) => {
      const place = `${p.letter}${String(p.octave)}`;
      if (p.accidental === (inForce.get(place) ?? signatureAccidental(count, p.letter)))
        return null;
      inForce.set(place, p.accidental);
      return p.accidental === 0 ? '♮' : accidentalSymbol(p.accidental);
    });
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

/** One accidental of a written key signature: which letter it alters, by how much, and where it sits. */
export interface SignatureAccidental {
  letter: Pitch['letter'];
  /** +1 sharp, -1 flat. */
  accidental: number;
  /** Staff position (0 = middle line). */
  position: number;
}

/**
 * Where each sharp or flat of a key signature is written, in order (book ch. 2.6, 3.3). The shapes are the
 * standard ones: in treble clef sharps go F5 C5 G5 D5 A4 E5 B4 and flats B4 E5 A4 D5 G4 C5 F4; bass and alto
 * use the same shape lower; tenor clef writes its sharps lower down so none sits above the staff. These
 * match VexFlow's drawing (`keysignature.js`), so a signature entered on the staff looks like the printed one.
 */
export function keySignatureLayout(k: KeyContext, clef: Clef): SignatureAccidental[] {
  const count = signatureCount(k);
  if (count === 0) return [];
  const sharps = count > 0;
  // Treble positions, in order; other clefs shift the whole shape (tenor sharps have their own shape).
  const SHAPES = {
    sharp: { treble: [4, 1, 5, 2, -1, 3, 0], tenor: [-2, 2, -1, 3, 0, 4, 1] },
    flat: { treble: [0, 3, -1, 2, -2, 1, -3] },
  };
  const SHIFT: Record<Clef, number> = { treble: 0, bass: -2, alto: -1, tenor: 1 };
  const positions =
    sharps && clef === 'tenor'
      ? SHAPES.sharp.tenor
      : (sharps ? SHAPES.sharp.treble : SHAPES.flat.treble).map((p) => p + SHIFT[clef]);
  return positions.slice(0, Math.abs(count)).map((position) => ({
    letter: pitchAtPosition(position, clef).letter,
    accidental: sharps ? 1 : -1,
    position,
  }));
}
