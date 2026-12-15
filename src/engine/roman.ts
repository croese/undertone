/**
 * Roman-numeral analysis (PLAN §4, book ch. 7–8, 17–21). Diatonic chords (M1); secondary chords (M6a):
 * V, V7, vii°, vii°7 and viiø7 of a major or minor diatonic chord, written "V7/V"; and (M6b) chords a
 * major key borrows from minor (♭VI, iv, vii°7), the Neapolitan (N6) and the augmented sixths (It+6, Fr+6,
 * Ger+6, EnGer+6), labelled as in the book (DECISIONS.md "M6 decisions").
 *
 * A chromatic chord is named by the first reading that fits, in the order the book introduces them:
 * diatonic, secondary, borrowed, Neapolitan, augmented sixth.
 *
 * Conventions (book ch. 7.1, 8.3): upper case = major, lower case = minor, ° diminished, + augmented,
 * ø half-diminished, "M7" for a major seventh (IM7). Inversions use figured bass, stacked in the UI:
 * V6/5 is shown as V⁶₅ (the user chose figured bass over the book's early "V7/3rd" labels).
 *
 * In minor, the raised 6̂ and 7̂ count as diatonic, so both v and V, VII and vii° are recognised
 * (book ch. 7.3).
 */

import {
  AUGMENTED_SIXTHS,
  type ChordId,
  type ChordQuality,
  chordTones,
  figuredBassFor,
  isAugmentedSixth,
  isLeadSheetOnly,
  loweredSixth,
  MEMBER_NAMES,
  makeChord,
} from './chord';
import { degreeNote, degreeOfLetter, isInKey, key as makeKey, type KeyContext } from './key';
import { type PitchName, pitchClass, samePitchName } from './pitch';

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
  /**
   * For a secondary (applied) chord, the numeral of the chord it belongs to: "V" in V7/V, "ii" in
   * vii°7/ii. Undefined for diatonic chords.
   */
  applied?: string;
  /**
   * How a chromatic chord got its name: a secondary chord (ch. 17–18) or a chord borrowed from the
   * parallel minor (mode mixture, ch. 19: ♭VI, iv). Undefined for diatonic chords.
   */
  chromatic?: 'secondary' | 'mixture' | 'neapolitan' | 'augmentedSixth' | 'augmentedDominant';
  /** One-line text form: "V6/5", "viiø7", "IVM7", "ii°6", "V6/5/ii", "♭VII". */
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
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion' | 'tones'> &
    Partial<Pick<ChordId, 'missing'>>,
  key: KeyContext,
): RomanAnalysis | null {
  // A 7(♭5) symbol has no numeral of its own, but its notes may be a French sixth (§21.4).
  if (isAugmentedSixth(chord.quality) || isLeadSheetOnly(chord.quality)) {
    return augmentedSixthReading(chord, key);
  }
  if (!chord.tones.every((tone) => isInKey(tone, key)))
    return (
      secondaryReadings(chord, key)[0] ??
      mixtureReading(chord, key) ??
      neapolitanReading(chord, key) ??
      augmentedSixthReading(chord, key) ??
      augmentedDominantReading(chord, key)
    );
  return diatonicAnalysis(chord, key);
}

function diatonicAnalysis(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion' | 'tones'>,
  key: KeyContext,
): RomanAnalysis {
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

// ── Secondary chords (book ch. 17–18) ─────────────────────────────────────────────────────────────────

/** The secondary chord types: dominants (ch. 17) and leading-tone chords (ch. 18). */
export const SECONDARY_TYPES = ['V', 'V7', 'vii°', 'vii°7', 'viiø7'] as const;
export type SecondaryType = (typeof SECONDARY_TYPES)[number];

const SECONDARY_SHAPE: Record<SecondaryType, { degree: 5 | 7; quality: ChordQuality }> = {
  V: { degree: 5, quality: 'maj' },
  V7: { degree: 5, quality: 'dom7' },
  'vii°': { degree: 7, quality: 'dim' },
  'vii°7': { degree: 7, quality: 'dim7' },
  viiø7: { degree: 7, quality: 'hdim7' },
};

/**
 * The diatonic chord on a degree as a target for tonicization, or null if it can't be one. Only major
 * and minor triads can be tonicized (a diminished chord isn't a key): ii, iii, IV, V and vi in major;
 * III, iv, V, VI and the subtonic VII in minor (book 17.3: V7/VII tonicizes the subtonic, vii° can't be
 * tonicized). In minor, V is major (raised 7̂) and VII uses the natural 7̂.
 */
export function tonicizable(key: KeyContext, degree: number): ChordId | null {
  if (degree === 1) return null;
  const chord =
    key.mode === 'minor' && degree === 7
      ? makeChord(degreeNote(key, 7), 'maj')
      : diatonicChord(key, degree);
  return chord.quality === 'maj' || chord.quality === 'min' ? chord : null;
}

/** The degrees that can be tonicized in a key (see `tonicizable`). */
export function tonicizableDegrees(key: KeyContext): number[] {
  return [2, 3, 4, 5, 6, 7].filter((d) => tonicizable(key, d) !== null);
}

/** The numeral of a target chord as it's written after the slash: "V", "ii", "VII". */
function targetNumeral(chord: ChordId, degree: number): string {
  const base = NUMERALS[degree - 1] as string;
  return chord.quality === 'maj' ? base : base.toLowerCase();
}

/**
 * The key a target chord stands for while it's tonicized: major for a major chord, minor for a minor one.
 * viiø7 only belongs to a major target, as in the book (18.1): over a minor target it would need the
 * target's own 6̂ raised.
 */
function localKey(target: ChordId): KeyContext {
  return makeKey(target.root, target.quality === 'maj' ? 'major' : 'minor');
}

/**
 * A secondary chord: `type` of the chord on `targetDegree`, e.g. (C major, 5, 'V7') → D7, V7/V. Throws if
 * the target can't be tonicized, or for viiø7 of a minor chord.
 */
export function secondaryChord(
  key: KeyContext,
  targetDegree: number,
  type: SecondaryType,
  inversion = 0,
): ChordId {
  const target = tonicizable(key, targetDegree);
  if (!target) throw new RangeError(`Degree ${String(targetDegree)} can't be tonicized`);
  if (type === 'viiø7' && target.quality !== 'maj') {
    throw new RangeError('viiø7 belongs to a major chord only');
  }
  const shape = SECONDARY_SHAPE[type];
  // The dominant (a fifth above the target) or the leading tone (a half step below it), the same in
  // either mode; the quality supplies the rest, so vii°7 gets the ♭6̂ and viiø7 the 6̂ of the target.
  const major = makeKey(target.root, 'major');
  return makeChord(degreeNote(major, shape.degree), shape.quality, inversion);
}

/**
 * A major key's chord borrowed from its parallel minor (mode mixture, book ch. 19): named as in minor, with
 * ♭ before a root that's lower than in major: ♭III, iv, ♭VI, ♭VII, ii°, iiø7, i. The book's chapter 9.6
 * already needs ♭VII (the subtonic in popular music). Null when it isn't one, or in a minor key (whose
 * borrowed major tonic, the Picardy third, comes with chapter 19 in M6b).
 */
export function mixtureReading(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion' | 'tones'>,
  key: KeyContext,
): RomanAnalysis | null {
  if (key.mode !== 'major') return null;
  const minor = makeKey(key.tonic, 'minor');
  // Natural minor and its raised 7̂ (the leading tone of harmonic minor), so vii°7 is borrowed too (§19.3:
  // B–D–F–A♭ in C). The raised 7̂ is the major key's own; a borrowed chord has a lowered note as well.
  const natural = [1, 2, 3, 4, 5, 6, 7].map((d) => degreeNote(minor, d));
  const collection = [...natural, degreeNote(minor, 7, true)];
  if (!chord.tones.every((t) => collection.some((n) => samePitchName(n, t)))) return null;
  const base = diatonicAnalysis(chord, minor);
  const degree = degreeOfLetter(key, chord.root.letter);
  const flat = degreeNote(key, degree).accidental > chord.root.accidental ? '♭' : '';
  const numeral = flat + base.numeral;
  return {
    ...base,
    numeral,
    chromatic: 'mixture',
    text: numeral + base.qualityMark + base.figures.join('/'),
  };
}

/**
 * The augmented dominant, V+ (G–B–D♯ in C; E–G♯–B♯ in A minor): V with its 5th raised, a chromatic passing
 * note on the way to 3̂ of I. Its augmented triad divides the octave evenly, so respelled it's V+ in two other
 * keys too: the enharmonic modulation by augmented triad (M6c, DECISIONS "M6c decisions"). Null otherwise.
 */
export function augmentedDominantReading(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion'>,
  key: KeyContext,
): RomanAnalysis | null {
  if (chord.quality !== 'aug' || !samePitchName(chord.root, degreeNote(key, 5))) return null;
  const figuredBass = figuredBassFor('aug', chord.inversion);
  const figures = figuredBass === '' ? [] : figuredBass.split('/');
  return {
    degree: 5,
    numeral: 'V',
    qualityMark: '+',
    figures,
    chromatic: 'augmentedDominant',
    text: `V+${figuredBass}`,
  };
}

/**
 * The Neapolitan (book ch. 20): a major triad on ♭2̂, in either mode, labelled N (N6 in first inversion,
 * its usual position) rather than ♭II. Null when the chord isn't one.
 */
export function neapolitanReading(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion'>,
  key: KeyContext,
): RomanAnalysis | null {
  if (!samePitchName(chord.root, neapolitanRoot(key)) || chord.quality !== 'maj') return null;
  const figuredBass = figuredBassFor('maj', chord.inversion);
  return {
    degree: 2,
    numeral: 'N',
    qualityMark: '',
    figures: figuredBass === '' ? [] : figuredBass.split('/'),
    chromatic: 'neapolitan',
    text: `N${figuredBass}`,
  };
}

/** ♭2̂: the root of the Neapolitan. */
function neapolitanRoot(key: KeyContext): PitchName {
  const second = degreeNote(key, 2);
  return { ...second, accidental: second.accidental - 1 };
}

/** The augmented sixths' names, as the numeral part of their label (It+6, Fr+6, Ger+6, EnGer+6). */
const AUGMENTED_SIXTH_NAMES: Record<(typeof AUGMENTED_SIXTHS)[number], string> = {
  it6: 'It',
  fr6: 'Fr',
  ger6: 'Ger',
  enGer6: 'EnGer',
};

/** A key's augmented sixth chord of one type, ♭6̂ in the bass. EnGer+6 exists in major keys only (§21.2). */
export function augmentedSixthChord(
  key: KeyContext,
  type: (typeof AUGMENTED_SIXTHS)[number],
): ChordId | null {
  if (type === 'enGer6' && key.mode !== 'major') return null;
  return makeChord(loweredSixth(key), type);
}

/**
 * Is this one of the key's augmented sixth chords (book ch. 21)? Read from its sounding notes, so a
 * lead-sheet A♭7 in C (A♭–C–E♭–G♭) is the Ger+6 the book writes that way (§21.4), and A♭7 without its 5th the
 * It+6. In a major key, Ger+6 and EnGer+6 sound alike: the spelling decides (D♯, not E♭, is EnGer+6).
 */
export function augmentedSixthReading(
  chord: Pick<ChordId, 'root' | 'quality' | 'tones'> & Partial<Pick<ChordId, 'missing'>>,
  key: KeyContext,
): RomanAnalysis | null {
  const sounding = chord.tones.filter(
    (_, i) => !(chord.missing ?? []).includes(MEMBER_NAMES[i] as string),
  );
  const pcs = new Set(sounding.map(pitchClass));
  const type = AUGMENTED_SIXTHS.find((t) => {
    if (isAugmentedSixth(chord.quality)) {
      return t === chord.quality && samePitchName(chord.root, loweredSixth(key));
    }
    const candidate = augmentedSixthChord(key, t);
    const want = new Set(candidate?.tones.map(pitchClass) ?? []);
    return want.size === pcs.size && [...pcs].every((pc) => want.has(pc));
  });
  if (!type || (type === 'enGer6' && key.mode !== 'major')) return null;
  // Same notes as Ger+6: only a written ♯2̂ makes it the enharmonic German.
  const raisedSecond = { ...degreeNote(key, 2), accidental: degreeNote(key, 2).accidental + 1 };
  const named =
    type === 'ger6' &&
    key.mode === 'major' &&
    chord.tones.some((t) => samePitchName(t, raisedSecond))
      ? 'enGer6'
      : type === 'enGer6' && !isAugmentedSixth(chord.quality)
        ? 'ger6'
        : type;
  const numeral = AUGMENTED_SIXTH_NAMES[named];
  return {
    degree: 6,
    numeral,
    qualityMark: '+',
    figures: ['6'],
    chromatic: 'augmentedSixth',
    text: `${numeral}+6`,
  };
}

/** Every reading of a chord as a secondary chord in a key, dominants first. */
export function secondaryReadings(
  chord: Pick<ChordId, 'root' | 'quality' | 'inversion' | 'tones'>,
  key: KeyContext,
): RomanAnalysis[] {
  const out: RomanAnalysis[] = [];
  for (const type of SECONDARY_TYPES) {
    for (const degree of tonicizableDegrees(key)) {
      const target = tonicizable(key, degree) as ChordId;
      if (type === 'viiø7' && target.quality !== 'maj') continue;
      const candidate = secondaryChord(key, degree, type);
      if (candidate.quality !== chord.quality || !samePitchName(candidate.root, chord.root))
        continue;
      const base = diatonicAnalysis(chord, localKey(target));
      // In the local key the numeral is V or vii; in a minor local key vii° is on the raised 7̂, which
      // diatonicAnalysis would mark only for 6̂, so the numeral is built from the type.
      const numeral = type.startsWith('V') ? 'V' : 'vii';
      const applied = targetNumeral(target, degree);
      const own = { ...base, numeral, text: numeral + base.qualityMark + base.figures.join('/') };
      out.push({
        ...own,
        degree: degreeOfLetter(key, chord.root.letter),
        applied,
        chromatic: 'secondary',
        text: `${own.text}/${applied}`,
      });
    }
  }
  return out;
}

// ── Parsing ─────────────────────────────────────────────────────────────────────────────────────────

const FIGURES: Record<string, { inversion: number; seventh: boolean }> = {
  '': { inversion: 0, seventh: false },
  '6': { inversion: 1, seventh: false },
  '64': { inversion: 2, seventh: false },
  '7': { inversion: 0, seventh: true },
  '65': { inversion: 1, seventh: true },
  '43': { inversion: 2, seventh: true },
  '42': { inversion: 3, seventh: true },
  '2': { inversion: 3, seventh: true },
};

/** Quality from the numeral's case, its mark and whether it's a seventh chord. */
function qualityFrom(upper: boolean, mark: string, seventh: boolean): ChordQuality | null {
  const key = `${upper ? 'U' : 'l'}${mark}${seventh ? '7' : ''}`;
  const table: Record<string, ChordQuality> = {
    U: 'maj',
    U7: 'dom7',
    UM7: 'maj7',
    'U+': 'aug',
    'U+7': 'aug7',
    'U+M7': 'augMaj7',
    l: 'min',
    l7: 'min7',
    lM7: 'minMaj7',
    'l°': 'dim',
    'l°7': 'dim7',
    lø7: 'hdim7',
  };
  return table[key] ?? null;
}

const NUMERAL_RE =
  /^([♭♯b#]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(\+M|[°oøM+])?((?:6\/?5|4\/?3|4\/?2|6\/?4|[762])?)$/;

/** One numeral without a slash target, in a key: its chord, or null if it isn't one. */
function parseNumeral(text: string, key: KeyContext): ChordId | null {
  const m = NUMERAL_RE.exec(text);
  if (!m) return null;
  const [, accidental = '', numeral = '', rawMark = '', rawFigures = ''] = m;
  const figures = FIGURES[rawFigures.replace('/', '')];
  if (!figures) return null;
  const mark = rawMark === 'o' ? '°' : rawMark;
  const upper = numeral === numeral.toUpperCase();
  const quality = qualityFrom(upper, mark, figures.seventh);
  if (!quality) return null;
  const degree = NUMERALS.indexOf(numeral.toUpperCase() as (typeof NUMERALS)[number]) + 1;
  // In minor the leading-tone chords (vii°, vii°7, viiø7) sit on the raised 7̂; VII is the subtonic.
  const raised = key.mode === 'minor' && degree === 7 && !upper;
  const natural = degreeNote(key, degree, raised);
  const shift = accidental === '♭' || accidental === 'b' ? -1 : accidental ? 1 : 0;
  const root = { letter: natural.letter, accidental: natural.accidental + shift };
  return makeChord(root, quality, figures.inversion);
}

/**
 * A Roman numeral in a key → the chord: "ii6", "V6/5", "vii°7", "♯vi°", and secondary chords "V7/V",
 * "vii°4/3/ii". Figures may be written "65" or "6/5"; "o" stands for °. Null if it can't be read.
 */
export function parseRoman(text: string, key: KeyContext): ChordId | null {
  const clean = text.trim().replace(/\s+/g, '');
  // The Neapolitan, "N", "N6", "N6/4" (§20.1), and the augmented sixths, "It+6", "Ger+6" (§21.2).
  const neapolitan = /^N(6\/?4|6)?$/.exec(clean);
  if (neapolitan) {
    const inversion = neapolitan[1]
      ? neapolitan[1].startsWith('6') && neapolitan[1].length > 1
        ? 2
        : 1
      : 0;
    return makeChord(neapolitanRoot(key), 'maj', inversion);
  }
  const sixth = /^(It|Fr|Ger|EnGer)\+?6$/.exec(clean);
  if (sixth) {
    const type = AUGMENTED_SIXTHS.find((t) => AUGMENTED_SIXTH_NAMES[t] === sixth[1]);
    return type ? augmentedSixthChord(key, type) : null;
  }
  // A slash followed by a letter starts the target ("V6/5/ii"); a slash followed by a digit is a figure.
  const m = /^(.*?)\/([♭♯b#]?[IViv]+)$/.exec(clean);
  if (m && /[IViv]$/.test(clean)) {
    const [, base = '', targetText = ''] = m;
    const target = parseNumeral(targetText, key);
    const degree = target ? degreeOfLetter(key, target.root.letter) : 0;
    const diatonic = degree > 0 ? tonicizable(key, degree) : null;
    if (!target || !diatonic || !samePitchName(diatonic.root, target.root)) return null;
    if (diatonic.quality !== target.quality) return null;
    return parseNumeral(base, localKey(diatonic));
  }
  return parseNumeral(clean, key);
}
