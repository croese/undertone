/**
 * Figured bass (book ch. 16, M6a): a bass note and figures → the chord above it, in a key.
 *
 * Figures are intervals above the bass, counted on the staff, with each note taking the key signature
 * (§16.1–16.2). Abbreviations: nothing = 5/3, "6" = 6/3, "6/4", "7" = 7/5/3, "6/5" = 6/5/3, "4/3" = 6/4/3,
 * "4/2" or "2" = 6/4/2. An accidental next to a figure alters that note from the key signature ("♯6",
 * "♭7", "♮3"); an accidental alone alters the third above the bass ("♯" over V in minor raises the leading
 * tone), as in §16.5. Figures are written top to bottom with "/" ("6/5"); "65" works too.
 */
import { signatureAccidental, signatureCount, type KeyContext } from './key';
import { letterAt, letterIndex, type PitchName } from './pitch';

/** The intervals each abbreviation stands for, low to high. */
const EXPAND: Record<string, readonly number[]> = {
  '': [3, 5],
  '5/3': [3, 5],
  '6': [3, 6],
  '6/3': [3, 6],
  '6/4': [4, 6],
  '7': [3, 5, 7],
  '7/5/3': [3, 5, 7],
  '6/5': [3, 5, 6],
  '6/5/3': [3, 5, 6],
  '4/3': [3, 4, 6],
  '6/4/3': [3, 4, 6],
  '4/2': [2, 4, 6],
  '2': [2, 4, 6],
  '6/4/2': [2, 4, 6],
};

interface Figure {
  number: number;
  /** -1 flat, 0 natural, +1 sharp, relative to the key signature; null: as the signature says. */
  alter: 'flat' | 'natural' | 'sharp' | null;
}

const ALTER: Record<string, Figure['alter']> = {
  '♯': 'sharp',
  '#': 'sharp',
  '♭': 'flat',
  b: 'flat',
  '♮': 'natural',
  n: 'natural',
};

/** Reads figures: "6/5", "65", "♯6", "♯", "6/♯4". Null if they don't form a chord this app knows. */
export function parseFigures(text: string): Figure[] | null {
  const parts = text.includes('/') ? text.split('/') : (text.match(/[♯#♭b♮n]?\d|[♯#♭b♮n]/g) ?? []);
  const figures: Figure[] = [];
  for (const part of parts) {
    const m = /^([♯#♭b♮n]?)(\d?)$/.exec(part.trim());
    if (!m || (m[1] === '' && m[2] === '')) return null;
    figures.push({ number: m[2] ? Number(m[2]) : 3, alter: ALTER[m[1] ?? ''] ?? null });
  }
  // The abbreviation is the figures' numbers, without lone accidentals standing for the third.
  const written = parts.filter((p) => /\d/.test(p)).map((p) => p.replace(/[^\d]/g, ''));
  const intervals = EXPAND[written.join('/')];
  if (!intervals) return null;
  // Every interval of the full chord, with its alteration if the figures name one.
  return intervals.map((number) => ({
    number,
    alter: figures.find((f) => f.number === number)?.alter ?? null,
  }));
}

/** The note `steps` letters above a bass note, as the key signature (and any alteration) spells it. */
function noteAbove(
  bass: PitchName,
  number: number,
  alter: Figure['alter'],
  key: KeyContext,
): PitchName {
  const letter = letterAt(letterIndex(bass.letter) + number - 1);
  const signed = signatureAccidental(signatureCount(key), letter);
  const accidental =
    alter === 'sharp'
      ? signed + 1
      : alter === 'flat'
        ? signed - 1
        : alter === 'natural'
          ? 0
          : signed;
  return { letter, accidental };
}

/**
 * The chord a bass note and figures stand for in a key, bass first then upward: (C major, B, "6/5") →
 * B D F G. Null if the figures can't be read.
 */
export function realizeFigures(
  bass: PitchName,
  figures: string,
  key: KeyContext,
): PitchName[] | null {
  const parsed = parseFigures(figures);
  if (!parsed) return null;
  return [bass, ...parsed.map((f) => noteAbove(bass, f.number, f.alter, key))];
}
