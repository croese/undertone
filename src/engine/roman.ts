/**
 * Roman-numeral analysis (PLAN §4, book ch. 7–8). M1 covers diatonic chords only; secondary functions,
 * mixture, the Neapolitan and augmented sixths come with their chapters in M6 (DECISIONS.md).
 *
 * Conventions (book ch. 7.1, 8.3): upper case = major, lower case = minor, ° diminished, + augmented,
 * ø half-diminished, "M7" for a major seventh (IM7). Inversions use figured bass, stacked in the UI:
 * V6/5 is shown as V⁶₅ (the user chose figured bass over the book's early "V7/3rd" labels).
 *
 * In minor, the raised 6̂ and 7̂ count as diatonic, so both v and V, VII and vii° are recognised
 * (book ch. 7.3).
 */

import {
  type ChordId,
  type ChordQuality,
  chordTones,
  figuredBassFor,
  isLeadSheetOnly,
  makeChord,
} from './chord';
import { degreeNote, degreeOfLetter, isInKey, type KeyContext } from './key';
import { type PitchName, samePitchName } from './pitch';

/** Triad and seventh qualities a diatonic chord can have (major or minor key, with raised 6̂/7̂). */
const DIATONIC_QUALITIES: readonly ChordQuality[] = [
  'maj',
  'min',
  'dim',
  'aug',
  'dom7',
  'maj7',
  'min7',
  'hdim7',
  'dim7',
  'minMaj7',
  'augMaj7',
];

export interface RomanAnalysis {
  /** Scale degree of the root, 1–7. */
  degree: number;
  /** The numeral with its case and any chromatic prefix: "V", "ii", "♯vi". */
  numeral: string;
  /** Quality mark after the numeral: "", "°", "ø", "+", "M". */
  qualityMark: string;
  /** Figured bass figures, top to bottom: ["6", "5"], ["7"], [] for a root-position triad. */
  figures: string[];
  /** One-line text form: "V6/5", "viiø7", "IVM7", "ii°6". */
  text: string;
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

const UPPER: ReadonlySet<ChordQuality> = new Set<ChordQuality>([
  'maj',
  'aug',
  'dom7',
  'maj7',
  'aug7',
  'augMaj7',
]);

const QUALITY_MARK: Partial<Record<ChordQuality, string>> = {
  dim: '°',
  aug: '+',
  maj7: 'M',
  hdim7: 'ø',
  dim7: '°',
  minMaj7: 'M',
  aug7: '+',
  augMaj7: '+M',
};

/**
 * The Roman numeral for a chord in a key, or null when the chord isn't diatonic there (or is a sus or
 * added-sixth chord, which have no Roman-numeral convention in the book).
 */
export function romanNumeral(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion' | 'tones'>,
  key: KeyContext,
): RomanAnalysis | null {
  if (isLeadSheetOnly(chord.quality)) return null;
  if (!chord.tones.every((tone) => isInKey(tone, key))) return null;
  const degree = degreeOfLetter(key, chord.root.letter);
  // The raised 6̂ in minor as a root is chromatic-looking enough to mark (♯vi°); the raised 7̂ is the
  // normal leading tone (vii°) and isn't marked.
  const raisedSixth =
    key.mode === 'minor' && degree === 6 && samePitchName(chord.root, degreeNote(key, 6, true));
  const base = NUMERALS[degree - 1] as string;
  const numeral = (raisedSixth ? '♯' : '') + (UPPER.has(chord.quality) ? base : base.toLowerCase());
  const qualityMark = QUALITY_MARK[chord.quality] ?? '';
  const figuredBass = figuredBassFor(chord.quality, chord.inversion);
  const figures = figuredBass === '' ? [] : figuredBass.split('/');
  return { degree, numeral, qualityMark, figures, text: numeral + qualityMark + figuredBass };
}

/** Copies of the readings with `roman` filled in where the chord is diatonic in `key`. */
export function withRomanNumerals(chords: readonly ChordId[], key: KeyContext): ChordId[] {
  return chords.map((chord) => {
    const analysis = romanNumeral(chord, key);
    return analysis ? { ...chord, roman: analysis.text } : chord;
  });
}

/**
 * The diatonic triad or seventh chord on a scale degree (book ch. 7.2–7.3, 8.3). In minor, chords on
 * 5̂ and 7̂ use the raised leading tone, as the book does (V, V7, vii°, vii°7); the others use natural
 * minor (i, ii°, III, iv, VI). `inversion` 0 = root position.
 */
export function diatonicChord(
  key: KeyContext,
  degree: number,
  seventh = false,
  inversion = 0,
): ChordId {
  if (!Number.isInteger(degree) || degree < 1 || degree > 7) {
    throw new RangeError(`No scale degree ${String(degree)}`);
  }
  const dominant = key.mode === 'minor' && (degree === 5 || degree === 7);
  const tones = Array.from({ length: seventh ? 4 : 3 }, (_, i) => {
    const d = ((degree - 1 + 2 * i) % 7) + 1;
    return degreeNote(key, d, dominant && d === 7);
  });
  const root = tones[0] as PitchName;
  const quality = DIATONIC_QUALITIES.find((q) => {
    const t = chordTones(root, q);
    return t.length === tones.length && t.every((p, i) => samePitchName(p, tones[i] ?? p));
  });
  if (!quality) throw new Error(`No chord quality for degree ${String(degree)}`);
  return makeChord(root, quality, inversion);
}
