/**
 * Spelled pitches: letter + accidental + octave.
 *
 * Part of the pure engine (PLAN §4). A MIDI number says *which key* was pressed; a `Pitch` says how it's
 * *written* (D♯4 and E♭4 are the same key but different notes on the staff). Everything that
 * needs spelling (intervals, scales, chords, the staff) works with `Pitch`, never with raw MIDI.
 *
 * Octaves follow scientific pitch notation, as the book does (§1.3): middle C = C4 = MIDI 60, and the
 * octave number belongs to the *letter*: B♯3 sounds like C4 but is written in octave 3.
 */

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** A spelled note without octave, e.g. the tonic of a key or a chord root. */
export interface PitchName {
  letter: Letter;
  /** Semitones: -2 = 𝄫, -1 = ♭, 0 = natural, +1 = ♯, +2 = 𝄪. */
  accidental: number;
}

export interface Pitch extends PitchName {
  octave: number;
}

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** Semitones above C for each natural letter. */
const LETTER_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The largest accidental the app spells (double sharp/flat), PLAN §4. */
export const MAX_ACCIDENTAL = 2;

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function letterIndex(letter: Letter): number {
  return LETTERS.indexOf(letter);
}

/** The letter `steps` letters above (or below, if negative) `letter`, wrapping B → C. */
export function letterAt(index: number): Letter {
  return LETTERS[mod(index, 7)] as Letter;
}

export function letterSemitones(letter: Letter): number {
  return LETTER_SEMITONES[letter];
}

/** Pitch class 0–11 (C = 0) of a spelled note: C♭ → 11, B♯ → 0. */
export function pitchClass(p: PitchName): number {
  return mod(LETTER_SEMITONES[p.letter] + p.accidental, 12);
}

export function pitchToMidi(p: Pitch): number {
  return (p.octave + 1) * 12 + LETTER_SEMITONES[p.letter] + p.accidental;
}

/**
 * Vertical staff position in diatonic steps (C4 = 28). Two notes with the same position sit on the same
 * line or space; intervals count these steps, not semitones.
 */
export function staffStep(p: Pitch): number {
  return p.octave * 7 + letterIndex(p.letter);
}

/** The natural pitch at a staff step (inverse of `staffStep` for naturals). */
export function pitchAtStep(step: number, accidental = 0): Pitch {
  return { letter: letterAt(step), accidental, octave: Math.floor(step / 7) };
}

/**
 * The pitch written with `letter` that sounds as `midi`, if it needs at most a double accidental.
 * E.g. (61, 'D') → D♭4; (60, 'B') → B♯3; (60, 'E') → null.
 */
export function spellMidiWithLetter(midi: number, letter: Letter): Pitch | null {
  // Choose the octave that puts the natural letter closest to the target, then fix it with the accidental.
  const base = LETTER_SEMITONES[letter];
  const octave = Math.round((midi - base) / 12) - 1;
  const accidental = midi - ((octave + 1) * 12 + base);
  if (Math.abs(accidental) > MAX_ACCIDENTAL) return null;
  return { letter, accidental, octave };
}

/**
 * Every reasonable spelling of a MIDI note (at most double sharp/flat), simplest first:
 * naturals, then single accidentals (sharp before flat), then doubles.
 * 63 → [D♯4, E♭4, F𝄫4]; 60 → [C4, B♯3, D𝄫4].
 */
export function midiToPitchCandidates(midi: number): Pitch[] {
  const out: Pitch[] = [];
  for (const letter of LETTERS) {
    const p = spellMidiWithLetter(midi, letter);
    if (p) out.push(p);
  }
  return out.sort((a, b) => accidentalCost(a.accidental) - accidentalCost(b.accidental));
}

/** Sort key: 0 natural, 1 sharp, 2 flat, 3 double sharp, 4 double flat. */
function accidentalCost(acc: number): number {
  return Math.abs(acc) * 2 - (acc > 0 ? 1 : 0);
}

export function samePitchName(a: PitchName, b: PitchName): boolean {
  return a.letter === b.letter && a.accidental === b.accidental;
}

export function samePitch(a: Pitch, b: Pitch): boolean {
  return samePitchName(a, b) && a.octave === b.octave;
}

export function isEnharmonic(a: Pitch, b: Pitch): boolean {
  return pitchToMidi(a) === pitchToMidi(b);
}

// ── Formatting and parsing ────────────────────────────────────────────────────────────────────────

const ACCIDENTAL_SYMBOLS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

export function accidentalSymbol(accidental: number): string {
  const symbol = ACCIDENTAL_SYMBOLS[accidental];
  if (symbol !== undefined) return symbol;
  return (accidental > 0 ? '♯' : '♭').repeat(Math.abs(accidental));
}

/** "E♭" — the book writes double accidentals with 𝄪 and 𝄫 (§1.4). */
export function formatPitchName(p: PitchName): string {
  return p.letter + accidentalSymbol(p.accidental);
}

/** "E♭4". */
export function formatPitch(p: Pitch): string {
  return formatPitchName(p) + String(p.octave);
}

const ACCIDENTAL_TOKENS: readonly (readonly [string, number])[] = [
  ['𝄪', 2],
  ['𝄫', -2],
  ['##', 2],
  ['bb', -2],
  ['♯', 1],
  ['♭', -1],
  ['#', 1],
  ['b', -1],
  ['x', 2],
  ['♮', 0],
];

function parseName(text: string): { name: PitchName; rest: string } | null {
  const first = text.charAt(0).toUpperCase();
  if (!LETTERS.includes(first as Letter)) return null;
  let rest = text.slice(1);
  let accidental = 0;
  let matched = true;
  while (matched) {
    matched = false;
    for (const [token, value] of ACCIDENTAL_TOKENS) {
      if (rest.startsWith(token)) {
        accidental += value;
        rest = rest.slice(token.length);
        matched = true;
        break;
      }
    }
  }
  return { name: { letter: first as Letter, accidental }, rest };
}

/**
 * Parse a note name without octave: "E♭", "Eb", "F#", "F𝄪", "Gbb", "e♭" (case-insensitive letter).
 * Throws on anything else. Used by tests, drill data and chord symbols.
 */
export function parsePitchName(text: string): PitchName {
  const parsed = parseName(text.trim());
  if (!parsed || parsed.rest !== '') throw new Error(`Not a note name: "${text}"`);
  return parsed.name;
}

/** Parse a note with octave: "E♭4", "C#-1", "B𝄫3". */
export function parsePitch(text: string): Pitch {
  const parsed = parseName(text.trim());
  if (!parsed || !/^-?\d+$/.test(parsed.rest)) throw new Error(`Not a pitch: "${text}"`);
  return { ...parsed.name, octave: Number(parsed.rest) };
}

// ── Circle of fifths ──────────────────────────────────────────────────────────────────────────────

/** Letters in fifths order starting from F: F C G D A E B. */
const FIFTHS_ORDER: readonly Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

/**
 * Position on the line of fifths, C = 0: G = 1, F = -1, F♯ = 6, B♭ = -2, C♭ = -7.
 * Each sharp adds 7 (seven fifths up returns to the same letter). Keys, signatures and the "fewest
 * accidentals" spelling rules all reduce to arithmetic on this number.
 */
export function fifthsOf(p: PitchName): number {
  return FIFTHS_ORDER.indexOf(p.letter) - 1 + 7 * p.accidental;
}

export function pitchNameFromFifths(fifths: number): PitchName {
  return {
    letter: FIFTHS_ORDER[mod(fifths + 1, 7)] as Letter,
    accidental: Math.floor((fifths + 1) / 7),
  };
}
