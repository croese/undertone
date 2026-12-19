/**
 * Pitch-class set theory (book ch. 33, M9c). Notes are numbers, C = 0 to B = 11, in no octave (§33.1).
 *
 * The method is John Rahn's, as the book's is: normal form compares the orderings of a set from the outside in, and
 * prime form takes the more left-packed of a set and its inversion. Allen Forte's original method gives another prime
 * form for six of the 208 set classes (`forteOwnForm`).
 */
import {
  formatPitchName,
  mod,
  parsePitchName,
  type Pitch,
  type PitchName,
  pitchClass,
  spellMidiWithLetter,
} from './pitch';

/** Pitch classes 0–11. Functions say whether the order counts. */
export type PcSet = number[];

/** The different pitch classes of some notes or numbers, in ascending order. */
export function toPcSet(numbers: readonly number[]): PcSet {
  return [...new Set(numbers.map((n) => mod(n, 12)))].sort((a, b) => a - b);
}

export function samePcs(a: readonly number[], b: readonly number[]): boolean {
  return toPcSet(a).join() === toPcSet(b).join();
}

// ── Writing sets ──────────────────────────────────────────────────────────────────────────────────

/** One character a number: T is 10 and E is 11, as in prime forms. */
export function pcDigit(n: number): string {
  return n === 10 ? 'T' : n === 11 ? 'E' : String(n);
}

/** Normal form: [11, 2, 3, 7]. */
export function formatSet(pcs: readonly number[]): string {
  return `[${pcs.join(', ')}]`;
}

/** Prime form: (0148). */
export function formatPrime(pcs: readonly number[]): string {
  return `(${pcs.map(pcDigit).join('')})`;
}

/** Interval vector: 101310. With ten or more notes a count can pass 9, so commas go in. */
export function formatVector(v: readonly number[]): string {
  return v.join(v.some((n) => n > 9) ? ', ' : '');
}

export interface ReadSet {
  pcs: PcSet;
  /** How it was read, when it could have been read another way. */
  note?: string;
}

/**
 * Read typed numbers or note names, or both, in the order typed ("11 2 3 7", "E♭, B, D"), or digits run together: a
 * prime form, which starts on 0 ("0148", "(0123468T)"), or all twelve (a tone row). T is 10. E is 11 among digits and in
 * a row of numbers, but the note E once there are note names, or when it's alone. Null when something can't be read.
 */
export function readPcs(text: string): { pcs: number[]; compact?: true; unclearE?: 4 | 11 } | null {
  const tokens = text.split(/[\s,;[\](){}]+/).filter(Boolean);
  const [only = ''] = tokens;
  if (tokens.length === 1 && /^(0[0-9TE]+|[0-9TE]{12})$/i.test(only)) {
    const pcs = Array.from(only.toUpperCase(), (d) =>
      d === 'T' ? 10 : d === 'E' ? 11 : Number(d),
    );
    return { pcs, compact: true };
  }
  const isNumber = (t: string) => /^(\d+|T)$/i.test(t);
  const isE = (t: string) => /^E$/i.test(t);
  const numbers = tokens.some(isNumber);
  const names = tokens.some((t) => !isNumber(t) && !isE(t));
  const eIsNote = names || !numbers;
  const pcs: number[] = [];
  for (const token of tokens) {
    if (/^T$/i.test(token)) pcs.push(10);
    else if (isNumber(token)) {
      if (Number(token) > 11) return null;
      pcs.push(Number(token));
    } else if (isE(token)) pcs.push(eIsNote ? 4 : 11);
    else {
      try {
        pcs.push(pitchClass(parsePitchName(token)));
      } catch {
        return null;
      }
    }
  }
  const unclear = tokens.some(isE) && (numbers || tokens.length === 1);
  return { pcs, ...(unclear ? { unclearE: eIsNote ? 4 : 11 } : {}) };
}

/** What to say when an unclear E was read as the note. */
export const E_IS_NOTE = 'E is read as the note E, 4. For 11, type 11.';

/** A typed set (`readPcs`), its order and repeats dropped; an empty text is an empty set. */
export function readSet(text: string): ReadSet | null {
  const read = readPcs(text);
  if (!read) return null;
  const note = read.compact
    ? `Read as a prime form: ${read.pcs.join(', ')}.`
    : read.unclearE === 11
      ? 'E is read as 11, as in a prime form. For the note E, type 4.'
      : read.unclearE === 4
        ? E_IS_NOTE
        : undefined;
  return { pcs: toPcSet(read.pcs), ...(note ? { note } : {}) };
}

/** Just the pitch classes of a typed set (`readSet`). */
export function parseSet(text: string): PcSet | null {
  return readSet(text)?.pcs ?? null;
}

const SPELLINGS: readonly (readonly string[])[] = [
  ['C'],
  ['C♯', 'D♭'],
  ['D'],
  ['E♭', 'D♯'],
  ['E'],
  ['F'],
  ['F♯', 'G♭'],
  ['G'],
  ['A♭', 'G♯'],
  ['A'],
  ['B♭', 'A♯'],
  ['B'],
];

/** "3" → "E♭ or D♯": every usual name of a pitch class. */
export function pcNames(pc: number): string {
  return (SPELLINGS[mod(pc, 12)] ?? []).join(' or ');
}

/**
 * Names for pitch classes shown on a staff in this order. Set theory doesn't care about spelling, but the staff has to
 * be readable: use as many letters as possible, and never put a natural after a sharp or flat on the same letter, where
 * you couldn't tell whether the accidental still holds.
 */
export function spellPcs(pcs: readonly number[]): PitchName[] {
  let best: { cost: number; names: PitchName[] } = { cost: Infinity, names: [] };
  const extend = (names: PitchName[], cost: number) => {
    if (cost >= best.cost) return;
    const pc = pcs[names.length];
    if (pc === undefined) {
      best = { cost, names };
      return;
    }
    for (const [i, text] of (SPELLINGS[mod(pc, 12)] ?? []).entries()) {
      const name = parsePitchName(text);
      const clashes = names.filter(
        (n) => n.letter === name.letter && n.accidental !== name.accidental,
      );
      const unclear = name.accidental === 0 && clashes.length > 0;
      extend([...names, name], cost + i * 0.1 + clashes.length + (unclear ? 10 : 0));
    }
  };
  extend([], 0);
  return best.names;
}

/** The set as rising notes, each above the last, the first in octave 4: [11, 2, 3] → B4 D5 E♭5. */
export function risingPitches(pcs: readonly number[]): Pitch[] {
  let midi = 59;
  return spellPcs(pcs).map((name) => {
    midi += mod(pitchClass(name) - midi - 1, 12) + 1;
    return spellMidiWithLetter(midi, name.letter) as Pitch;
  });
}

// ── Normal and prime form ─────────────────────────────────────────────────────────────────────────

export interface Ordering {
  pcs: PcSet;
  /** Half steps from the first note to each of the others. The last is the span. */
  sizes: number[];
}

/** Every way to write the set rising within an octave: one for each note it could start on (§33.2). */
export function orderings(numbers: readonly number[]): Ordering[] {
  const pcs = toPcSet(numbers);
  return pcs.map((first, i) => {
    const order = [...pcs.slice(i), ...pcs.slice(0, i)];
    return { pcs: order, sizes: order.slice(1).map((p) => mod(p - first, 12)) };
  });
}

/** Which ordering is more compact, comparing the span, then the next note in, and so on. 0: an absolute tie. */
function compareSizes(a: Ordering, b: Ordering): number {
  for (let i = a.sizes.length - 1; i >= 0; i--) {
    const d = (a.sizes[i] ?? 0) - (b.sizes[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export interface NormalForm extends Ordering {
  /** What settled it: the smallest span alone, the notes inside it, or (an absolute tie) the lowest first number. */
  settledBy: 'span' | 'inside' | 'lowest';
}

export function findNormalForm(numbers: readonly number[]): NormalForm {
  // Orderings come lowest first number first, and sort is stable, so an absolute tie goes to the lowest.
  const [first = { pcs: [], sizes: [] }, ...rest] = orderings(numbers).sort(compareSizes);
  const span = (o: Ordering) => o.sizes.at(-1) ?? 0;
  const [second] = rest;
  const settledBy =
    !second || span(first) < span(second)
      ? 'span'
      : compareSizes(first, second) < 0
        ? 'inside'
        : 'lowest';
  return { ...first, settledBy };
}

/** The most compact ordering: B D E♭ G → [11, 2, 3, 7] (§33.2). */
export function normalForm(numbers: readonly number[]): PcSet {
  return findNormalForm(numbers).pcs;
}

/** The same shape from 0: [11, 2, 3, 7] → 0 3 4 8. */
export function fromZero(pcs: readonly number[]): PcSet {
  const [first = 0] = pcs;
  return pcs.map((p) => mod(p - first, 12));
}

export interface PrimeForm {
  normal: PcSet;
  /** The normal form moved to start on 0. */
  zeroed: PcSet;
  /** The inversion, in normal form, and that moved to 0. */
  inverted: PcSet;
  invertedZeroed: PcSet;
  prime: PcSet;
  /** Which of the two is the prime form; 'both' when they're the same (the set is its own mirror image). */
  from: 'set' | 'inversion' | 'both';
}

/** The prime form and the steps that lead to it (§33.3). */
export function findPrimeForm(numbers: readonly number[]): PrimeForm {
  const normal = normalForm(numbers);
  const inverted = normalForm(normal.map((p) => -p));
  const zeroed = fromZero(normal);
  const invertedZeroed = fromZero(inverted);
  const order = compareSizes(
    { pcs: zeroed, sizes: zeroed.slice(1) },
    { pcs: invertedZeroed, sizes: invertedZeroed.slice(1) },
  );
  return {
    normal,
    zeroed,
    inverted,
    invertedZeroed,
    prime: order <= 0 ? zeroed : invertedZeroed,
    from: order === 0 ? 'both' : order < 0 ? 'set' : 'inversion',
  };
}

export function primeForm(numbers: readonly number[]): PcSet {
  return findPrimeForm(numbers).prime;
}

// ── Intervals ─────────────────────────────────────────────────────────────────────────────────────

/** 1–6: the shorter way round the clock between two pitch classes (§33.4). */
export function intervalClass(a: number, b: number): number {
  const up = mod(b - a, 12);
  return Math.min(up, 12 - up);
}

/** Every pair of notes, sorted by interval class: index 0 holds the pairs of class 1. */
export function intervalPairs(pcs: readonly number[]): [number, number][][] {
  const out: [number, number][][] = Array.from({ length: 6 }, () => []);
  pcs.forEach((a, i) => {
    for (const b of pcs.slice(i + 1)) out[intervalClass(a, b) - 1]?.push([a, b]);
  });
  return out;
}

/** How many pairs of each interval class, 1 to 6: a half-diminished 7th → 0 1 2 1 1 1. */
export function intervalVector(numbers: readonly number[]): number[] {
  return intervalPairs(toPcSet(numbers)).map((pairs) => pairs.length);
}

// ── Set classes ───────────────────────────────────────────────────────────────────────────────────

export interface SetClass {
  /** "4–Z15". */
  forte: string;
  prime: PcSet;
  vector: number[];
  /** Shares its interval vector with another set class. */
  z: boolean;
}

/**
 * Every set class of 3 to 9 notes with Forte's number (§33.5–33.6): number:prime form, in Forte's order, which can't be
 * worked out. Everything else about them is computed.
 */
const FORTE_TABLE: Record<number, string> = {
  3: '1:012 2:013 3:014 4:015 5:016 6:024 7:025 8:026 9:027 10:036 11:037 12:048',
  4: '1:0123 2:0124 3:0134 4:0125 5:0126 6:0127 7:0145 8:0156 9:0167 10:0235 11:0135 12:0236 13:0136 14:0237 Z15:0146 16:0157 17:0347 18:0147 19:0148 20:0158 21:0246 22:0247 23:0257 24:0248 25:0268 26:0358 27:0258 28:0369 Z29:0137',
  5: '1:01234 2:01235 3:01245 4:01236 5:01237 6:01256 7:01267 8:02346 9:01246 10:01346 11:02347 Z12:01356 13:01248 14:01257 15:01268 16:01347 Z17:01348 Z18:01457 19:01367 20:01568 21:01458 22:01478 23:02357 24:01357 25:02358 26:02458 27:01358 28:02368 29:01368 30:01468 31:01369 32:01469 33:02468 34:02469 35:02479 Z36:01247 Z37:03458 Z38:01258',
  6: '1:012345 2:012346 Z3:012356 Z4:012456 5:012367 Z6:012567 7:012678 8:023457 9:012357 Z10:013457 Z11:012457 Z12:012467 Z13:013467 14:013458 15:012458 16:014568 Z17:012478 18:012578 Z19:013478 20:014589 21:023468 22:012468 Z23:023568 Z24:013468 Z25:013568 Z26:013578 27:013469 Z28:013569 Z29:023679 30:013679 31:014579 32:024579 33:023579 34:013579 35:02468T Z36:012347 Z37:012348 Z38:012378 Z39:023458 Z40:012358 Z41:012368 Z42:012369 Z43:012568 Z44:012569 Z45:023469 Z46:012469 Z47:012479 Z48:012579 Z49:013479 Z50:014679',
  7: '1:0123456 2:0123457 3:0123458 4:0123467 5:0123567 6:0123478 7:0123678 8:0234568 9:0123468 10:0123469 11:0134568 Z12:0123479 13:0124568 14:0123578 15:0124678 16:0123569 Z17:0124569 Z18:0145679 19:0123679 20:0125679 21:0124589 22:0125689 23:0234579 24:0123579 25:0234679 26:0134579 27:0124579 28:0135679 29:0124679 30:0124689 31:0134679 32:0134689 33:012468T 34:013468T 35:013568T Z36:0123568 Z37:0134578 Z38:0124578',
  8: '1:01234567 2:01234568 3:01234569 4:01234578 5:01234678 6:01235678 7:01234589 8:01234789 9:01236789 10:02345679 11:01234579 12:01345679 13:01234679 14:01245679 Z15:01234689 16:01235789 17:01345689 18:01235689 19:01245689 20:01245789 21:0123468T 22:0123568T 23:0123578T 24:0124568T 25:0124678T 26:0134578T 27:0124578T 28:0134679T Z29:01235679',
  9: '1:012345678 2:012345679 3:012345689 4:012345789 5:012346789 6:01234568T 7:01234578T 8:01234678T 9:01235678T 10:01234679T 11:01235679T 12:01245689T',
};

export const SET_CLASSES: readonly SetClass[] = Object.entries(FORTE_TABLE).flatMap(
  ([size, entries]) =>
    entries.split(' ').map((entry) => {
      const [number = '', digits = ''] = entry.split(':');
      const prime = Array.from(digits, (d) => (d === 'T' ? 10 : Number(d)));
      return {
        forte: `${size}–${number}`,
        prime,
        vector: intervalVector(prime),
        z: number.startsWith('Z'),
      };
    }),
);

const BY_PRIME = new Map(SET_CLASSES.map((c) => [c.prime.join(), c]));
const BY_FORTE = new Map(SET_CLASSES.map((c) => [c.forte, c]));

/** The set class of some notes; undefined outside 3–9 different ones, which the table leaves out. */
export function setClassOf(numbers: readonly number[]): SetClass | undefined {
  return BY_PRIME.get(primeForm(numbers).join());
}

export function setClassByForte(forte: string): SetClass | undefined {
  return BY_FORTE.get(forte);
}

/** The other set class with the same interval vector, for a Z set. */
export function zPartner(c: SetClass): SetClass | undefined {
  if (!c.z) return undefined;
  return SET_CLASSES.find(
    (o) => o !== c && o.prime.length === c.prime.length && o.vector.join() === c.vector.join(),
  );
}

/** The pitch classes a set leaves out, in normal form. */
export function complement(numbers: readonly number[]): PcSet {
  const pcs = toPcSet(numbers);
  return normalForm(Array.from({ length: 12 }, (_, i) => i).filter((i) => !pcs.includes(i)));
}

/** Where Forte's own prime form differs from Rahn's (§33.6's footnotes), by Forte number. */
const FORTE_OWN: Record<string, PcSet> = {
  '5–20': [0, 1, 3, 7, 8],
  '6–Z29': [0, 1, 3, 6, 8, 9],
  '6–31': [0, 1, 3, 5, 8, 9],
  '7–Z18': [0, 1, 2, 3, 5, 8, 9],
  '7–20': [0, 1, 2, 4, 7, 8, 9],
  '8–26': [0, 1, 2, 4, 5, 7, 9, 10],
};

/** Forte's own prime form for this set class, when it isn't Rahn's. */
export function forteOwnForm(c: SetClass): PcSet | undefined {
  return FORTE_OWN[c.forte];
}

/** Set classes you already know from tonal music. */
const FAMILIAR: Record<string, string> = {
  '3–10': 'diminished triad',
  '3–11': 'major and minor triads',
  '3–12': 'augmented triad',
  '4–20': 'major 7th chord',
  '4–26': 'minor 7th chord',
  '4–27': 'dominant and half-diminished 7th chords',
  '4–28': 'fully diminished 7th chord',
  '5–35': 'major and minor pentatonic scales',
  '6–35': 'whole tone scale',
  '7–32': 'harmonic minor scale',
  '7–34': 'ascending melodic minor scale',
  '7–35': 'major scale and its modes',
  '8–28': 'octatonic scale',
};

export function familiarName(c: SetClass): string | undefined {
  return FAMILIAR[c.forte];
}
export const FAMILIAR_CLASSES = Object.keys(FAMILIAR);

// ── Transposition and inversion ───────────────────────────────────────────────────────────────────

/** Tn: move up n half steps. TnI: turn over around C (0), then move up n (§33.7–33.8). */
export interface SetOperation {
  invert: boolean;
  n: number;
}

/** One number through an operation: 4 at T₃I is 11. */
export function operate(pc: number, { invert, n }: SetOperation): number {
  return mod((invert ? -pc : pc) + n, 12);
}

/** A set through an operation, in normal form: [2, 4, 5] at T₇I is [2, 3, 5]. */
export function operateOnSet(pcs: readonly number[], op: SetOperation): PcSet {
  return normalForm(pcs.map((p) => operate(p, op)));
}

/** 11 → ₁₁. */
export const subscript = (n: number) =>
  Array.from(String(n), (d) => String.fromCodePoint(0x2080 + Number(d))).join('');

/** T₄, T₁₁I. */
export function formatOperation({ invert, n }: SetOperation): string {
  return `T${subscript(n)}${invert ? 'I' : ''}`;
}

/** Every operation that turns one set into the other: none, one, or several for a symmetrical set. */
export function operationsBetween(a: readonly number[], b: readonly number[]): SetOperation[] {
  return [false, true].flatMap((invert) =>
    Array.from({ length: 12 }, (_, n) => ({ invert, n })).filter((op) =>
      samePcs(
        a.map((p) => operate(p, op)),
        b,
      ),
    ),
  );
}

/** "C♯/D♭", for a clock face's labels. */
export function pcLabel(pc: number): string {
  return (SPELLINGS[mod(pc, 12)] ?? [])
    .map(parsePitchName)
    .sort((a, b) => b.accidental - a.accidental)
    .map(formatPitchName)
    .join('/');
}
