/**
 * Keys, key signatures and key finding (PLAN §4, book ch. 2–3).
 *
 * Key signatures are arithmetic on the line of fifths (`fifthsOf` in pitch.ts): a major key's signature
 * is its tonic's fifths position (G = 1 sharp, B♭ = -2 = two flats), and a minor key shares the signature
 * of its relative major, three fifths lower (E minor → 1 sharp).
 */

import { parseInterval, transpose } from './interval';
import {
  accidentalSymbol,
  fifthsOf,
  formatPitchName,
  letterAt,
  letterIndex,
  mod,
  type Letter,
  type PitchName,
  pitchClass,
  pitchNameFromFifths,
  parsePitchName,
  samePitchName,
} from './pitch';
import { degreeName, type DegreeName, parseDegreeName, scale } from './scale';

export type Mode = 'major' | 'minor';

export interface KeyContext {
  /** Octave is irrelevant for a key; a `Pitch` can be passed too. */
  tonic: PitchName;
  mode: Mode;
}

export interface KeySignature {
  /** Positive = sharps, negative = flats. Real keys use -7..7; beyond that are "theoretical" keys. */
  count: number;
  /** The altered notes in signature order (F♯ C♯ G♯… or B♭ E♭ A♭…). */
  accidentals: PitchName[];
}

const SHARP_ORDER: readonly Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

/** Build a key: key('B♭', 'major'), key('g♯', 'minor') (the book writes minor keys in lower case). */
export function key(tonic: PitchName | string, mode: Mode): KeyContext {
  const t = typeof tonic === 'string' ? parsePitchName(tonic) : tonic;
  return { tonic: { letter: t.letter, accidental: t.accidental }, mode };
}

/** Signed count: +sharps / -flats. */
export function signatureCount(k: KeyContext): number {
  return fifthsOf(k.tonic) - (k.mode === 'minor' ? 3 : 0);
}

/** The accidental a key signature gives to a letter: (count 2, 'C') → +1 (C♯ in D major). */
export function signatureAccidental(count: number, letter: Letter): number {
  const fifths = SHARP_ORDER.indexOf(letter) - 1;
  return Math.floor((count - fifths + 5) / 7);
}

export function keySignature(k: KeyContext): KeySignature {
  const count = signatureCount(k);
  const accidentals: PitchName[] = [];
  const order = count >= 0 ? SHARP_ORDER : [...SHARP_ORDER].reverse();
  for (let n = 0; n < Math.abs(count); n++) {
    const letter = order[n % 7] as Letter;
    accidentals.push({ letter, accidental: signatureAccidental(count, letter) });
  }
  return { count, accidentals };
}

export function keyFromSignature(count: number, mode: Mode): KeyContext {
  return { tonic: pitchNameFromFifths(count + (mode === 'minor' ? 3 : 0)), mode };
}

export function relativeKey(k: KeyContext): KeyContext {
  return keyFromSignature(signatureCount(k), k.mode === 'major' ? 'minor' : 'major');
}

export function parallelKey(k: KeyContext): KeyContext {
  return { tonic: k.tonic, mode: k.mode === 'major' ? 'minor' : 'major' };
}

/** "B♭ major", "g♯ minor" (the book writes minor keys in lower case). */
export function formatKey(k: KeyContext): string {
  const name = formatPitchName(k.tonic);
  return k.mode === 'major'
    ? `${name} major`
    : `${name.charAt(0).toLowerCase()}${name.slice(1)} minor`;
}

/** "C:" for C major, "f♯:" for F♯ minor (book §22.1: upper case major, lower case minor). */
export function keyLabel(k: KeyContext): string {
  const letter = k.mode === 'major' ? k.tonic.letter : k.tonic.letter.toLowerCase();
  return `${letter}${accidentalSymbol(k.tonic.accidental)}:`;
}

/** Reads "C:", "f#:", "B♭:", "bb:" (b-flat minor), with or without the colon. Null if it isn't a key. */
export function parseKeyLabel(text: string): KeyContext | null {
  const m = /^([A-Ga-g])(♯|♭|#|b|x|𝄪|𝄫|bb)?:?$/.exec(text.trim());
  if (!m) return null;
  const [, letter = '', acc = ''] = m;
  const accidental =
    acc === '♯' || acc === '#'
      ? 1
      : acc === '♭' || acc === 'b'
        ? -1
        : acc === 'x' || acc === '𝄪'
          ? 2
          : acc === '𝄫' || acc === 'bb'
            ? -2
            : 0;
  const upper = letter === letter.toUpperCase();
  return key({ letter: letter.toUpperCase() as Letter, accidental }, upper ? 'major' : 'minor');
}

export function sameKey(a: KeyContext, b: KeyContext): boolean {
  return a.mode === b.mode && samePitchName(a.tonic, b.tonic);
}

/** The seven diatonic notes (natural minor for minor keys), tonic first. */
export function diatonicNotes(k: KeyContext): PitchName[] {
  return scale(k.tonic, k.mode === 'major' ? 'major' : 'naturalMinor').map(
    ({ letter, accidental }) => ({
      letter,
      accidental,
    }),
  );
}

/**
 * The note a key uses for each letter-degree (1–7). In minor, `raised` gives the leading-tone or raised
 * 6̂ forms from harmonic/melodic minor: degree(c minor, 7, raised) = B♮.
 */
export function degreeNote(k: KeyContext, degree: number, raised = false): PitchName {
  const letter = letterAt(letterIndex(k.tonic.letter) + degree - 1);
  const accidental =
    signatureAccidental(signatureCount(k), letter) + (raised && k.mode === 'minor' ? 1 : 0);
  return { letter, accidental };
}

/** Which degree (1–7) a note's letter is in this key, ignoring accidentals. */
export function degreeOfLetter(k: KeyContext, letter: Letter): number {
  return mod(letterIndex(letter) - letterIndex(k.tonic.letter), 7) + 1;
}

/** Name of the scale degree a note has in a key, or null if it's not a diatonic note there. */
export function degreeNameOf(k: KeyContext, note: PitchName): DegreeName | null {
  const degree = degreeOfLetter(k, note.letter);
  if (samePitchName(degreeNote(k, degree), note))
    return degreeName(degree, k.mode === 'minor' && degree === 7);
  if (k.mode === 'minor' && degree === 7 && samePitchName(degreeNote(k, 7, true), note))
    return 'leading tone';
  return null;
}

const DEGREE_INTERVALS_MAJOR = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'];
const DEGREE_INTERVALS_MINOR = ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'];

/**
 * Book ex. 3.4.4: "minor: A♭ is the mediant" → f minor. Works out the tonic by going down from the note
 * by that degree's interval. "leading tone" in minor means the raised 7̂; "subtonic" the lowered one.
 */
export function keyFromDegree(note: PitchName, degreeNameText: string, mode: Mode): KeyContext {
  const { degree, lowered } = parseDegreeName(degreeNameText);
  const table = mode === 'major' ? DEGREE_INTERVALS_MAJOR : DEGREE_INTERVALS_MINOR;
  let interval = table[degree - 1] as string;
  if (mode === 'minor' && degree === 7 && !lowered) interval = 'M7';
  if (mode === 'major' && degree === 7 && lowered) interval = 'm7';
  const tonic = transpose({ ...note, octave: 4 }, parseInterval(interval), 'down');
  return { tonic: { letter: tonic.letter, accidental: tonic.accidental }, mode };
}

// ── Key finding (Krumhansl–Kessler) ───────────────────────────────────────────────────────────────

/**
 * Krumhansl & Kessler (1982) probe-tone profiles: how well each pitch class (from the tonic) "fits" a
 * major or minor key. Correlating a passage's pitch-class weights with all 24 rotated profiles gives a
 * ranked guess at the key. Used by the Sandbox's key auto-detect (PLAN §5).
 */
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export interface KeyEstimate {
  key: KeyContext;
  /** Pearson correlation, -1..1. */
  score: number;
}

/** Conventional tonic spelling for a pitch class: the one with the smaller signature (D♭ not C♯ major). */
export function conventionalTonic(pc: number, mode: Mode): PitchName {
  const offset = mode === 'minor' ? 3 : 0;
  // Fifths positions with this pitch class lie 12 apart (C♯ = 7, D♭ = -5); pick the one whose
  // signature is closest to zero, preferring sharps on a tie (F♯ major, d♯ minor).
  let best: number | null = null;
  for (let f = -14; f <= 14; f++) {
    if (pitchClass(pitchNameFromFifths(f)) !== pc) continue;
    if (best === null || Math.abs(f - offset) < Math.abs(best - offset)) best = f;
    else if (Math.abs(f - offset) === Math.abs(best - offset) && f > best) best = f;
  }
  return pitchNameFromFifths(best ?? 0);
}

function correlation(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = (xs[i] as number) - mx;
    const b = (ys[i] as number) - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return dx === 0 || dy === 0 ? 0 : num / Math.sqrt(dx * dy);
}

/**
 * Rank all 24 keys for a set of pitch-class weights (index 0 = C; e.g. note durations or counts).
 * Returns [] when there's nothing to go on (all weights equal, e.g. no notes yet).
 */
export function estimateKey(weights: readonly number[]): KeyEstimate[] {
  if (weights.length !== 12) throw new Error('estimateKey needs 12 pitch-class weights');
  const out: KeyEstimate[] = [];
  for (let pc = 0; pc < 12; pc++) {
    for (const mode of ['major', 'minor'] as const) {
      const profile = mode === 'major' ? KK_MAJOR : KK_MINOR;
      const rotated = weights.map((_, i) => profile[mod(i - pc, 12)] as number);
      out.push({
        key: { tonic: conventionalTonic(pc, mode), mode },
        score: correlation(weights, rotated),
      });
    }
  }
  if (out.every((e) => e.score === 0)) return [];
  return out.sort((a, b) => b.score - a.score);
}

// ── Key collections (used for spelling and roman numerals) ────────────────────────────────────────

/**
 * The notes a key normally uses. Major: the seven diatonic notes. Minor: natural minor plus the raised
 * 6̂ and 7̂ of melodic/harmonic minor, which is why minor has both v and V, VII and vii° (book ch. 7.3).
 */
export function keyCollection(k: KeyContext): PitchName[] {
  const notes = diatonicNotes(k);
  if (k.mode === 'minor') notes.push(degreeNote(k, 6, true), degreeNote(k, 7, true));
  return notes;
}

export function isInKey(note: PitchName, k: KeyContext): boolean {
  return keyCollection(k).some((n) => samePitchName(n, note));
}

export const C_MAJOR: KeyContext = { tonic: { letter: 'C', accidental: 0 }, mode: 'major' };

/** Every key with at most seven sharps or flats, ordered by signature (7 flats → 7 sharps). */
export function allKeys(mode: Mode): KeyContext[] {
  const out: KeyContext[] = [];
  for (let count = -7; count <= 7; count++) out.push(keyFromSignature(count, mode));
  return out;
}

/** A stable string id for a key, e.g. "B♭-major" (for select boxes and storage). */
export function keyId(k: KeyContext): string {
  return `${formatPitchName(k.tonic)}-${k.mode}`;
}

export function parseKeyId(id: string): KeyContext {
  const [tonic, mode] = id.split('-');
  if (!tonic || (mode !== 'major' && mode !== 'minor')) throw new Error(`Not a key id: "${id}"`);
  return key(tonic, mode);
}
