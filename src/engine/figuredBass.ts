/**
 * Figured bass (book ch. 16, M6a): a bass note and figures → the chord above it, in a key.
 *
 * Figures are intervals above the bass, counted on the staff, with each note taking the key signature
 * (§16.1–16.2). Abbreviations: nothing = 5/3, "6" = 6/3, "6/4", "7" = 7/5/3, "6/5" = 6/5/3, "4/3" = 6/4/3,
 * "4/2" or "2" = 6/4/2. An accidental next to a figure alters that note from the key signature ("♯6",
 * "♭7", "♮3"); an accidental alone alters the third above the bass ("♯" over V in minor raises the leading
 * tone), as in §16.5. Figures are written top to bottom with "/" ("6/5"); "65" works too.
 */
import { type ChordId, figuredBassFor } from './chord';
import { signatureAccidental, signatureCount, type KeyContext } from './key';
import { letterAt, letterIndex, type PitchName } from './pitch';

/** The intervals each abbreviation stands for, low to high. */
const EXPAND: Record<string, readonly number[]> = {
  '': [3, 5],
  '5': [3, 5],
  '5/3': [3, 5],
  '6': [3, 6],
  '6/3': [3, 6],
  '6/4': [4, 6],
  '7': [3, 5, 7],
  '7/5': [3, 5, 7],
  '7/3': [3, 5, 7],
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

/** The intervals above the bass each chord member sits at, by inversion: root position 3 5 7, … */
export function intervalsAboveBass(seventh: boolean, inversion: number): number[] {
  const triad = [
    [3, 5],
    [3, 6],
    [4, 6],
  ];
  const sevenths = [
    [3, 5, 7],
    [3, 5, 6],
    [3, 4, 6],
    [2, 4, 6],
  ];
  return (seventh ? sevenths : triad)[inversion] ?? [];
}

/**
 * The figures for a chord in a key (book 16.2, 16.5): the inversion's abbreviation, plus an accidental for
 * every note the key signature doesn't give. An altered note the abbreviation leaves out is added: a lone
 * accidental for the 3rd ("♯" for V in minor, "7/♯" for V7), otherwise the number with its accidental
 * ("♯6/4/3" for V⁴₃ in minor). Top figure first, "/" between.
 */
export function figuresFor(
  chord: Pick<ChordId, 'tones' | 'inversion' | 'quality' | 'bass'>,
  key: KeyContext,
): string {
  const seventh = chord.tones.length === 4;
  const above = intervalsAboveBass(seventh, chord.inversion);
  const abbreviation = figuredBassFor(chord.quality, chord.inversion);
  const shown = abbreviation === '' ? [] : abbreviation.split('/').map(Number);
  const count = signatureCount(key);
  const figures = new Map<number, string>(shown.map((n) => [n, String(n)]));
  for (const number of above) {
    const letter = letterAt(letterIndex(chord.bass.letter) + number - 1);
    const tone = chord.tones.find((t) => t.letter === letter);
    if (!tone || tone.accidental === signatureAccidental(count, letter)) continue;
    const symbol = tone.accidental === 0 ? '♮' : tone.accidental > 0 ? '♯' : '♭';
    figures.set(number, number === 3 && !figures.has(3) ? symbol : symbol + String(number));
  }
  return [...figures.entries()]
    .sort(([a, x], [b, y]) => {
      // A lone accidental (the 3rd) goes at the bottom.
      const lone = (n: number, text: string) => (n === 3 && !/\d/.test(text) ? -1 : n);
      return lone(b, y) - lone(a, x);
    })
    .map(([, text]) => text)
    .join('/');
}
