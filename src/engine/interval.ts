/**
 * Spelled intervals (PLAN §4, book ch. 5).
 *
 * An interval has a *number* (count the letters/staff steps, both ends included) and a *quality*
 * (how many semitones that number spans compared with the major/perfect size). Because the number
 * comes from the letters, C–D♯ is an augmented 2nd and C–E♭ a minor 3rd, though both are 3 semitones.
 */

import {
  letterAt,
  letterIndex,
  letterSemitones,
  mod,
  type Pitch,
  pitchToMidi,
  staffStep,
} from './pitch';

export type IntervalQuality = 'P' | 'M' | 'm' | 'A' | 'd' | 'AA' | 'dd';

export interface SpelledInterval {
  /** 1 = unison, 8 = octave, 10 = compound 3rd. Always ≥ 1. */
  number: number;
  quality: IntervalQuality;
}

export type Direction = 'up' | 'down';

/** Semitones in the major or perfect version of each simple number (index = number - 1). */
const BASE_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;

/** Unisons, 4ths, 5ths and octaves are "perfect" intervals; the rest are major/minor. */
export function isPerfectClass(number: number): boolean {
  const simple = simpleNumber(number);
  return simple === 1 || simple === 4 || simple === 5 || simple === 8;
}

/** 10 → 3, 8 → 8 (an octave stays an octave), 15 → 8. */
export function simpleNumber(number: number): number {
  if (number <= 8) return number;
  return mod(number - 1, 7) + 1 === 1 ? 8 : mod(number - 1, 7) + 1;
}

/** Quality → semitones away from the major/perfect size. */
function qualityOffset(quality: IntervalQuality, perfect: boolean): number {
  if (perfect) {
    const offsets: Partial<Record<IntervalQuality, number>> = { P: 0, A: 1, AA: 2, d: -1, dd: -2 };
    const offset = offsets[quality];
    if (offset === undefined) throw new Error(`${quality} is not a quality for a perfect interval`);
    return offset;
  }
  const offsets: Partial<Record<IntervalQuality, number>> = {
    M: 0,
    m: -1,
    A: 1,
    AA: 2,
    d: -2,
    dd: -3,
  };
  const offset = offsets[quality];
  if (offset === undefined)
    throw new Error(`${quality} is not a quality for a major/minor interval`);
  return offset;
}

function qualityFromOffset(offset: number, perfect: boolean): IntervalQuality {
  const table: Record<number, IntervalQuality> = perfect
    ? { [-2]: 'dd', [-1]: 'd', 0: 'P', 1: 'A', 2: 'AA' }
    : { [-3]: 'dd', [-2]: 'd', [-1]: 'm', 0: 'M', 1: 'A', 2: 'AA' };
  const quality = table[offset];
  if (!quality) throw new RangeError('Interval is beyond doubly augmented/diminished');
  return quality;
}

/** Semitones spanned by a spelled interval: M3 → 4, P8 → 12, m10 → 15. */
export function intervalSemitones(i: SpelledInterval): number {
  const steps = i.number - 1;
  const octaves = Math.floor(steps / 7);
  const base = BASE_SEMITONES[steps % 7] as number;
  return octaves * 12 + base + qualityOffset(i.quality, isPerfectClass(i.number));
}

/**
 * The interval between two pitches, measured from the lower to the higher (order of arguments doesn't
 * matter). "Lower" is decided by staff position, so B♯3–C4 is a diminished 2nd even though they sound alike.
 */
export function intervalBetween(a: Pitch, b: Pitch): SpelledInterval {
  const [low, high] = orderByStaff(a, b);
  const steps = staffStep(high) - staffStep(low);
  const semitones = pitchToMidi(high) - pitchToMidi(low);
  const octaves = Math.floor(steps / 7);
  const base = BASE_SEMITONES[steps % 7] as number;
  const number = steps + 1;
  return {
    number,
    quality: qualityFromOffset(semitones - octaves * 12 - base, isPerfectClass(number)),
  };
}

/** Whether `b` is written above (`up`) or below `a`. Same staff position counts as up. */
export function directionBetween(a: Pitch, b: Pitch): Direction {
  const [low] = orderByStaff(a, b);
  return low === a ? 'up' : 'down';
}

function orderByStaff(a: Pitch, b: Pitch): [Pitch, Pitch] {
  const diff = staffStep(b) - staffStep(a);
  if (diff > 0) return [a, b];
  if (diff < 0) return [b, a];
  // Same line or space (C–C♯): the lower-sounding one is the bottom, so the result is a unison or larger.
  return pitchToMidi(a) <= pitchToMidi(b) ? [a, b] : [b, a];
}

/** Write the note a given interval above or below `p`: (C4, M3, up) → E4; (C4, M3, down) → A♭3. */
export function transpose(p: Pitch, i: SpelledInterval, dir: Direction = 'up'): Pitch {
  const sign = dir === 'up' ? 1 : -1;
  const targetStep = staffStep(p) + sign * (i.number - 1);
  const letter = letterAt(targetStep);
  const octave = Math.floor(targetStep / 7);
  const targetMidi = pitchToMidi(p) + sign * intervalSemitones(i);
  const accidental = targetMidi - ((octave + 1) * 12 + letterSemitones(letter));
  return { letter, accidental, octave };
}

/** Inversion within the octave (ch. 5.4): numbers sum to 9, M↔m, A↔d, P stays P. M3 → m6, A4 → d5. */
export function invertInterval(i: SpelledInterval): SpelledInterval {
  const simple = simpleNumber(i.number);
  const swap: Record<IntervalQuality, IntervalQuality> = {
    P: 'P',
    M: 'm',
    m: 'M',
    A: 'd',
    d: 'A',
    AA: 'dd',
    dd: 'AA',
  };
  return { number: 9 - simple, quality: swap[i.quality] };
}

/** Reduce a compound interval to its simple form: m10 → m3. An octave stays P8. */
export function simplifyInterval(i: SpelledInterval): SpelledInterval {
  return { number: simpleNumber(i.number), quality: i.quality };
}

/**
 * The usual name for a number of semitones, for naming what someone *played* (no spelling to go on):
 * 0 → P1, 3 → m3, 6 → A4 (the tritone), 12 → P8, 16 → M10. Negative counts are measured downward.
 */
export function intervalFromSemitones(semitones: number): SpelledInterval {
  const size = Math.abs(semitones);
  const SIMPLE: readonly SpelledInterval[] = [
    { number: 1, quality: 'P' },
    { number: 2, quality: 'm' },
    { number: 2, quality: 'M' },
    { number: 3, quality: 'm' },
    { number: 3, quality: 'M' },
    { number: 4, quality: 'P' },
    { number: 4, quality: 'A' },
    { number: 5, quality: 'P' },
    { number: 6, quality: 'm' },
    { number: 6, quality: 'M' },
    { number: 7, quality: 'm' },
    { number: 7, quality: 'M' },
  ];
  const octaves = Math.floor(size / 12);
  const simple = SIMPLE[size % 12] as SpelledInterval;
  if (octaves > 0 && simple.number === 1) return { number: 7 * octaves + 1, quality: 'P' };
  return { number: simple.number + 7 * octaves, quality: simple.quality };
}

/** Number of letter steps (0–6) from one letter to another going up. */
export function letterSteps(from: Pitch['letter'], to: Pitch['letter']): number {
  return mod(letterIndex(to) - letterIndex(from), 7);
}

// ── Names ─────────────────────────────────────────────────────────────────────────────────────────

/** Canonical short name used in code and drill data: "M3", "P5", "A4", "d5", "m10". */
export function intervalName(i: SpelledInterval): string {
  return i.quality + String(i.number);
}

/**
 * Display name in the book's style (ch. 5): augmented as "+", diminished as "°": "+4", "°5", "M3".
 * The book's answers use "+4"; "°" matches its triad symbols.
 */
export function formatInterval(i: SpelledInterval): string {
  const symbol: Record<IntervalQuality, string> = {
    P: 'P',
    M: 'M',
    m: 'm',
    A: '+',
    d: '°',
    AA: '++',
    dd: '°°',
  };
  return symbol[i.quality] + String(i.number);
}

const QUALITY_WORDS: Record<IntervalQuality, string> = {
  P: 'perfect',
  M: 'major',
  m: 'minor',
  A: 'augmented',
  d: 'diminished',
  AA: 'doubly augmented',
  dd: 'doubly diminished',
};

/** The number in words: 1 → "unison", 3 → "3rd", 8 → "octave", 11 → "11th". */
export function ordinal(n: number): string {
  if (n === 1) return 'unison';
  if (n === 8) return 'octave';
  const lastTwo = n % 100;
  const suffix =
    lastTwo >= 11 && lastTwo <= 13
      ? 'th'
      : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10];
  return String(n) + (suffix ?? 'th');
}

/** "minor 6th", "perfect unison", "augmented 4th". */
export function intervalLongName(i: SpelledInterval): string {
  return `${QUALITY_WORDS[i.quality]} ${ordinal(i.number)}`;
}

/** Parse "M3", "P5", "A4", "+4", "d5", "°5", "m10", "AA6". */
export function parseInterval(text: string): SpelledInterval {
  const match = /^(AA|dd|\+\+|°°|P|M|m|A|d|\+|°)(\d+)$/.exec(text.trim());
  if (!match) throw new Error(`Not an interval: "${text}"`);
  const aliases: Record<string, IntervalQuality> = { '+': 'A', '°': 'd', '++': 'AA', '°°': 'dd' };
  const raw = match[1] as string;
  const quality = aliases[raw] ?? (raw as IntervalQuality);
  const number = Number(match[2]);
  if (number < 1) throw new Error(`Not an interval: "${text}"`);
  // Validates the quality against the number (throws for "P3" or "M5").
  qualityOffset(quality, isPerfectClass(number));
  return { number, quality };
}
