/**
 * Scales as lists of spelled intervals above a tonic (PLAN §4, book ch. 2–3).
 *
 * Defining each scale by intervals rather than semitone steps means the spelling comes out right
 * automatically: D♭ major is D♭ E♭ F G♭ A♭ B♭ C, never C♯ D♯ … mixed with flats.
 */

import { intervalBetween, parseInterval, type SpelledInterval, transpose } from './interval';
import { type Pitch, type PitchName } from './pitch';

export type ScaleType =
  | 'major'
  | 'naturalMinor'
  | 'harmonicMinor'
  | 'melodicMinor'
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'majorPentatonic'
  | 'minorPentatonic'
  | 'blues'
  | 'bebopDominant'
  | 'wholeTone'
  | 'octatonicHalfWhole'
  | 'octatonicWholeHalf'
  // Book ch. 31.9 (M9b): the modes of melodic minor, under the book's names, and two more.
  | 'phrygianDorian'
  | 'lydianAugmented'
  | 'lydianDominant'
  | 'mixolydianFlat6'
  | 'locrianSharp2'
  | 'altered'
  | 'bebopMajor'
  | 'hexatonic';

const SCALE_INTERVALS: Record<ScaleType, readonly string[]> = {
  major: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'],
  naturalMinor: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'],
  harmonicMinor: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'],
  // Ascending form; descending melodic minor is the natural minor (book ch. 3.2).
  melodicMinor: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'M7'],
  ionian: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'],
  dorian: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'm7'],
  phrygian: ['P1', 'm2', 'm3', 'P4', 'P5', 'm6', 'm7'],
  lydian: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'M7'],
  mixolydian: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7'],
  aeolian: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'],
  locrian: ['P1', 'm2', 'm3', 'P4', 'd5', 'm6', 'm7'],
  majorPentatonic: ['P1', 'M2', 'M3', 'P5', 'M6'],
  minorPentatonic: ['P1', 'm3', 'P4', 'P5', 'm7'],
  // The "blue note" is spelled as a lowered 5th (♭5̂), the usual lead-sheet spelling.
  blues: ['P1', 'm3', 'P4', 'd5', 'P5', 'm7'],
  bebopDominant: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7', 'M7'],
  wholeTone: ['P1', 'M2', 'M3', 'A4', 'A5', 'm7'],
  // Eight notes on seven letters, so one letter repeats; these are the common spellings.
  octatonicHalfWhole: ['P1', 'm2', 'm3', 'M3', 'A4', 'P5', 'M6', 'm7'],
  octatonicWholeHalf: ['P1', 'M2', 'm3', 'P4', 'd5', 'm6', 'M6', 'M7'],
  // Modes 2 to 7 of ascending melodic minor.
  phrygianDorian: ['P1', 'm2', 'm3', 'P4', 'P5', 'M6', 'm7'],
  lydianAugmented: ['P1', 'M2', 'M3', 'A4', 'A5', 'M6', 'M7'],
  lydianDominant: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'm7'],
  mixolydianFlat6: ['P1', 'M2', 'M3', 'P4', 'P5', 'm6', 'm7'],
  locrianSharp2: ['P1', 'M2', 'm3', 'P4', 'd5', 'm6', 'm7'],
  // "Diminished-whole tone" in the book. Its ♭4 sounds as a major 3rd.
  altered: ['P1', 'm2', 'm3', 'd4', 'd5', 'm6', 'm7'],
  bebopMajor: ['P1', 'M2', 'M3', 'P4', 'P5', 'A5', 'M6', 'M7'],
  hexatonic: ['P1', 'm2', 'M3', 'P4', 'A5', 'M6'],
};

export const SCALE_TYPES = Object.keys(SCALE_INTERVALS) as ScaleType[];

export function scaleIntervals(type: ScaleType): SpelledInterval[] {
  return SCALE_INTERVALS[type].map(parseInterval);
}

/**
 * The notes of a scale going up from `tonic` (one octave, without the repeated top tonic).
 * A tonic without an octave starts in octave 4.
 */
export function scale(tonic: PitchName | Pitch, type: ScaleType): Pitch[] {
  const start: Pitch = {
    letter: tonic.letter,
    accidental: tonic.accidental,
    octave: 'octave' in tonic ? tonic.octave : 4,
  };
  return scaleIntervals(type).map((i) => transpose(start, i, 'up'));
}

/** Descending melodic minor (ch. 3.2): the natural minor, top to bottom. */
export function melodicMinorDescending(tonic: PitchName | Pitch): Pitch[] {
  return scale(tonic, 'naturalMinor').reverse();
}

/**
 * The step from each note to the next as W (whole), H (half), "W+H" (augmented 2nd, harmonic minor) or an
 * interval name for anything larger. The last step returns to the tonic an octave up, so a 7-note scale gives
 * 7 labels: major → W W H W W W H.
 */
export function stepLabels(notes: readonly Pitch[]): string[] {
  const labels: Record<string, string> = {
    m2: 'H',
    M2: 'W',
    A2: 'W+H',
    m3: 'm3',
    M3: 'M3',
    A1: 'H',
  };
  return notes.map((a, n) => {
    const b =
      n + 1 < notes.length
        ? (notes[n + 1] as Pitch)
        : { ...(notes[0] as Pitch), octave: (notes[0] as Pitch).octave + 1 };
    const i = intervalBetween(a, b);
    const key = i.quality + String(i.number);
    return labels[key] ?? key;
  });
}

/** The scale's step pattern as one string: major → "WWHWWWH". */
export function stepPattern(notes: readonly Pitch[]): string {
  return stepLabels(notes).join('');
}

// ── Scale-degree names (book ch. 3.3) ─────────────────────────────────────────────────────────────

export type DegreeName =
  | 'tonic'
  | 'supertonic'
  | 'mediant'
  | 'subdominant'
  | 'dominant'
  | 'submediant'
  | 'leading tone'
  | 'subtonic';

const DEGREE_NAMES: readonly DegreeName[] = [
  'tonic',
  'supertonic',
  'mediant',
  'subdominant',
  'dominant',
  'submediant',
  'leading tone',
];

/**
 * Name of a scale degree (1–7). The 7th degree is the "leading tone" when it's a half step below the
 * tonic and the "subtonic" when it's a whole step below (lowered 7̂ in natural minor), as in the book.
 */
export function degreeName(degree: number, seventhIsLowered = false): DegreeName {
  if (degree === 7 && seventhIsLowered) return 'subtonic';
  const name = DEGREE_NAMES[degree - 1];
  if (!name) throw new RangeError(`No scale degree ${String(degree)}`);
  return name;
}

export function parseDegreeName(name: string): { degree: number; lowered: boolean } {
  const normal = name.trim().toLowerCase().replace('-', ' ');
  if (normal === 'subtonic') return { degree: 7, lowered: true };
  const index = DEGREE_NAMES.indexOf(normal as DegreeName);
  if (index < 0) throw new Error(`Not a scale-degree name: "${name}"`);
  return { degree: index + 1, lowered: false };
}
