/**
 * Modulation (book ch. 22–23; M6c, DECISIONS.md "M6c decisions"): closely related keys, how a new key relates to the old one, and pivot chords between two keys:
 * - diatonic pivots, named diatonically in both keys (vi in C = ii in G, §22.4);
 * - chromatic pivots, chromatic in at least one key (♭VI in C = IV in E♭, a secondary or the Neapolitan, §22.6);
 * - enharmonic pivots (ch. 23), the same sound spelled another way: V7 ↔ Ger+6 (§23.2), a fully diminished
 *   seventh as vii°7 of another key (§23.3), and an augmented triad as V+ of another key.
 * Pure: the pivot-chord finder, the progression builder and the modulation drills all build on it.
 */
import { type ChordId, type ChordQuality, makeChord } from './chord';
import {
  degreeNote,
  degreeOfLetter,
  formatKey,
  key as makeKey,
  type KeyContext,
  keyLabel,
  parallelKey,
  relativeKey,
  sameKey,
} from './key';
import { transpose } from './interval';
import {
  formatPitchName,
  midiToPitchCandidates,
  type PitchName,
  pitchClass,
  samePitchName,
} from './pitch';
import { harmonicFunction, progressionPalette } from './progression';
import { diatonicChord, type RomanAnalysis, romanNumeral } from './roman';

/**
 * The five closely related keys (book §22.3): the keys of the major and minor triads of the key (natural
 * minor in a minor key), its tonic left out. Their signatures differ by one accidental at most.
 */
export function closelyRelatedKeys(k: KeyContext): KeyContext[] {
  const scale = k.mode === 'minor' ? makeKey(k.tonic, 'minor') : k;
  const out: KeyContext[] = [];
  for (let degree = 2; degree <= 7; degree++) {
    const root = degreeNote(scale, degree);
    const triad = diatonicChord(scale, degree, false);
    // In minor, v and VII come from natural minor (the subtonic), not the raised 7̂.
    const natural = k.mode === 'minor' && (degree === 5 || degree === 7);
    const quality = natural ? (degree === 5 ? 'min' : 'maj') : triad.quality;
    if (quality === 'maj') out.push(makeKey(root, 'major'));
    else if (quality === 'min') out.push(makeKey(root, 'minor'));
  }
  return out;
}

export function isCloselyRelated(from: KeyContext, to: KeyContext): boolean {
  return closelyRelatedKeys(from).some((k) => sameKey(k, to));
}

export interface KeyRelation {
  /**
   * The new tonic as a numeral of the old key: its degree, ♭ or ♯ where it differs from the old key's note,
   * upper case for a major key ("V", "vi", "♭III", "II"). Never a secondary numeral: C → D is II, not V/V.
   */
  numeral: string;
  /** In words: "the dominant", "the relative minor", "the parallel minor", "a closely related key". */
  name: string;
}

/** Names for the dominant and subdominant keys, used whatever the old key's mode. */
const DOMINANT_NAMES: Record<string, string> = {
  V: 'the dominant',
  v: 'the minor dominant',
  IV: 'the subdominant',
  iv: 'the minor subdominant',
};

/**
 * Names for the other degrees, used only for a closely related key: C to B major is VII, but B is C's leading
 * tone, not its subtonic, and C to E major is III without being "the mediant" of the book's §22.3.
 */
const RELATED_NAMES: Record<string, string> = {
  ii: 'the supertonic',
  iii: 'the mediant',
  III: 'the mediant',
  vi: 'the submediant',
  VI: 'the submediant',
  VII: 'the subtonic',
};

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** The new key's tonic as a degree of the old key, with its alteration, cased by the new key's mode. */
function keyNumeral(from: KeyContext, to: KeyContext): string {
  const degree = degreeOfLetter(from, to.tonic.letter);
  const change = to.tonic.accidental - degreeNote(from, degree).accidental;
  const sign = change === 0 ? '' : change < 0 ? '♭'.repeat(-change) : '♯'.repeat(change);
  const numeral = NUMERALS[degree - 1] ?? '';
  return sign + (to.mode === 'major' ? numeral : numeral.toLowerCase());
}

/** How `to` relates to `from` (book §22.3), from the old key's point of view. */
export function keyRelation(from: KeyContext, to: KeyContext): KeyRelation {
  const numeral = keyNumeral(from, to);
  if (sameKey(relativeKey(from), to)) {
    return { numeral, name: from.mode === 'major' ? 'the relative minor' : 'the relative major' };
  }
  if (sameKey(parallelKey(from), to)) {
    return { numeral, name: to.mode === 'minor' ? 'the parallel minor' : 'the parallel major' };
  }
  const dominant = DOMINANT_NAMES[numeral];
  if (dominant) return { numeral, name: dominant };
  if (!isCloselyRelated(from, to)) return { numeral, name: 'a distant key' };
  return { numeral, name: RELATED_NAMES[numeral] ?? 'a closely related key' };
}

/**
 * The four chromatic mediants of a major or minor triad (book §22.7): triads of the same quality whose roots
 * are a major or minor 3rd above or below. They share one common tone at most, and a modulation by one
 * often holds that tone (a common-tone modulation). Order: m3 up, M3 up, m3 down, M3 down.
 */
export function chromaticMediants(root: PitchName, quality: 'maj' | 'min'): ChordId[] {
  const at = (number: number, q: 'M' | 'm', dir: 'up' | 'down') => {
    const p = transpose({ ...root, octave: 4 }, { number, quality: q }, dir);
    return makeChord({ letter: p.letter, accidental: p.accidental }, quality);
  };
  return [at(3, 'm', 'up'), at(3, 'M', 'up'), at(3, 'm', 'down'), at(3, 'M', 'down')];
}

export type PivotKind = 'diatonic' | 'chromatic' | 'enharmonic';

export interface Pivot {
  kind: PivotKind;
  /** The chord as spelled in the old key, and its numeral there. */
  fromChord: ChordId;
  from: RomanAnalysis;
  /** The chord as spelled in the new key (the same chord unless the pivot is enharmonic). */
  toChord: ChordId;
  to: RomanAnalysis;
}

/** Spellings of a chord's notes as other chords of the same quality (a diminished seventh has four roots). */
function respellings(chord: ChordId, quality: ChordQuality): ChordId[] {
  const pcs = new Set(chord.tones.map(pitchClass));
  const out: ChordId[] = [];
  for (const tone of chord.tones) {
    for (const root of midiToPitchCandidates(60 + pitchClass(tone))) {
      if (Math.abs(root.accidental) > 1) continue;
      const c = makeChord({ letter: root.letter, accidental: root.accidental }, quality);
      const same = c.tones.length === pcs.size && c.tones.every((t) => pcs.has(pitchClass(t)));
      const tidy = c.tones.every((t) => Math.abs(t.accidental) <= 2);
      if (same && tidy && !out.some((o) => samePitchName(o.root, c.root))) out.push(c);
    }
  }
  return out;
}

/** The chords that could pivot into a key, with their numerals there: its palette in root position, plus V+ and vii°7. */
function candidates(to: KeyContext): { chord: ChordId; analysis: RomanAnalysis }[] {
  const cached = candidateCache.get(keyLabel(to));
  if (cached) return cached;
  const chords: ChordId[] = [];
  const add = (c: ChordId) => {
    if (!chords.some((o) => samePitchName(o.root, c.root) && o.quality === c.quality))
      chords.push(c);
  };
  for (const group of progressionPalette(to)) {
    for (const entry of group.chords) {
      // N6 stays in first inversion (its usual form); everything else in root position.
      const neapolitan = entry.analysis.chromatic === 'neapolitan';
      if (neapolitan && entry.chord.inversion !== 1) continue;
      add(makeChord(entry.chord.root, entry.chord.quality, neapolitan ? 1 : 0));
    }
  }
  add(makeChord(degreeNote(to, 5), 'aug'));
  add(makeChord(degreeNote(to, 7, true), 'dim7'));
  const out = chords.flatMap((chord) => {
    const analysis = romanNumeral(chord, to);
    return analysis ? [{ chord, analysis }] : [];
  });
  candidateCache.set(keyLabel(to), out);
  return out;
}

const candidateCache = new Map<string, { chord: ChordId; analysis: RomanAnalysis }[]>();

const DOMINANT_LIKE: ReadonlySet<ChordQuality> = new Set(['dom7', 'ger6', 'enGer6']);

/** The kind of a pivot: enharmonic if respelled (or V7 ↔ Ger+6), chromatic if chromatic on either side. */
function kindOf(
  fromChord: ChordId,
  from: RomanAnalysis,
  toChord: ChordId,
  to: RomanAnalysis,
): PivotKind {
  const respelled = !fromChord.tones.every((t, i) => {
    const u = toChord.tones[i];
    return u !== undefined && samePitchName(t, u);
  });
  const sixthAsSeventh =
    (from.chromatic === 'augmentedSixth') !== (to.chromatic === 'augmentedSixth') &&
    DOMINANT_LIKE.has(fromChord.quality);
  if (respelled || sixthAsSeventh) return 'enharmonic';
  return from.chromatic === undefined && to.chromatic === undefined ? 'diatonic' : 'chromatic';
}

/** How plainly the old key names a spelling: diatonically, then as its own V+ or vii°7, then otherwise. */
function fromPlainness(p: Pivot): number {
  if (p.from.chromatic === undefined && p.from.applied === undefined) return 0;
  if (p.from.chromatic === 'augmentedDominant') return 1;
  if (p.from.applied === undefined && p.from.degree === 7) return 1;
  return 2;
}

/** Pre-dominants in the new key make the smoothest pivots (book §22.4.2); then tonic, then dominant. */
function pivotRank(p: Pivot): number {
  const kind = { diatonic: 0, chromatic: 100, enharmonic: 200 }[p.kind];
  const fn = harmonicFunction(p.to);
  const order = fn === 'predominant' ? 0 : fn === 'tonic' || fn === 'tonicProlongation' ? 20 : 40;
  // Plain major and minor triads before sevenths and diminished chords (ii = iv before viiø7 = iiø7).
  const plain = p.toChord.quality === 'maj' || p.toChord.quality === 'min' ? 0 : 10;
  // Secondary in both keys: last of the chromatic pivots.
  const bothSecondary = p.from.applied !== undefined && p.to.applied !== undefined ? 50 : 0;
  return kind + order + plain + bothSecondary + p.to.degree;
}

/**
 * Every chord with a name in both keys: diatonic pivots first, then chromatic, then enharmonic; within each,
 * pre-dominants of the new key first. With `enharmonic: false`, only chords spelled the same in both keys.
 */
export function pivotChords(
  from: KeyContext,
  to: KeyContext,
  {
    enharmonic = true,
    qualities,
  }: {
    enharmonic?: boolean;
    /** Only chords of these qualities in the new key (a drill asking about V7 = Ger+6). */
    qualities?: readonly ChordQuality[];
  } = {},
): Pivot[] {
  // Pure and asked often (the drills look at many key pairs), so cached.
  const cacheKey = `${keyLabel(from)}${keyLabel(to)}${String(enharmonic)}${qualities?.join() ?? ''}`;
  const cached = pivotCache.get(cacheKey);
  if (cached) return cached;
  const found = findPivots(from, to, enharmonic, qualities);
  pivotCache.set(cacheKey, found);
  return found;
}

const pivotCache = new Map<string, Pivot[]>();

/** The other spellings a chord can pivot as: a diminished seventh's or augmented triad's, V7 ↔ Ger+6. */
function enharmonicSpellings(c: ChordId): ChordId[] {
  if (c.quality === 'dim7' || c.quality === 'aug') {
    return respellings(c, c.quality).filter((r) => !samePitchName(r.root, c.root));
  }
  if (c.quality === 'dom7') return [makeChord(c.root, 'ger6')];
  if (c.quality === 'ger6') return [makeChord(c.root, 'dom7')];
  return [];
}

/**
 * Does `key` name this chord, as a pivot of this kind would need: diatonically (a diatonic pivot), in any
 * spelling (enharmonic), or as written (chromatic)? Cheaper than listing every pivot into `key`.
 */
export function namesChord(key: KeyContext, chord: ChordId, kind: PivotKind): boolean {
  const spellings = kind === 'enharmonic' ? [chord, ...enharmonicSpellings(chord)] : [chord];
  return spellings.some((c) => {
    const a = romanNumeral(c, key);
    if (!a) return false;
    return kind === 'diatonic' ? a.chromatic === undefined && a.applied === undefined : true;
  });
}

function findPivots(
  from: KeyContext,
  to: KeyContext,
  enharmonic: boolean,
  qualities: readonly ChordQuality[] | undefined,
): Pivot[] {
  const out: Pivot[] = [];
  for (const { chord: toChord, analysis: to_ } of candidates(to)) {
    if (qualities && !qualities.includes(toChord.quality)) continue;
    const spellings = [toChord, ...(enharmonic ? enharmonicSpellings(toChord) : [])];
    let best: Pivot | undefined;
    for (const fromChord of spellings) {
      const from_ = romanNumeral(fromChord, from);
      if (!from_) continue;
      // Secondary in both keys: a secondary dominant can pivot (V7/ii = V7/V, book §22.6.1); a secondary
      // leading-tone chord in both keys would list every respelling of every diminished chord, so it's left out.
      if (from_.applied !== undefined && to_.applied !== undefined && to_.numeral !== 'V') continue;
      const kind = kindOf(fromChord, from_, toChord, to_);
      if (kind === 'enharmonic' && !enharmonic) continue;
      const pivot = { kind, fromChord, from: from_, toChord, to: to_ };
      if (!best || fromPlainness(pivot) < fromPlainness(best)) best = pivot;
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => pivotRank(a) - pivotRank(b));
}

/** What follows a pivot in the new key to confirm it: the flowchart's way to a cadence. */
function cadenceAfter(p: Pivot, to: KeyContext): string[] {
  const I = to.mode === 'major' ? 'I' : 'i';
  const fn = harmonicFunction(p.to);
  if (p.to.chromatic === 'augmentedSixth') return [to.mode === 'major' ? 'I6/4' : 'i6/4', 'V7', I];
  const target = p.to.applied?.replace(/^\//, '');
  if (target !== undefined) {
    // A secondary chord goes to its target first.
    return /^V$/i.test(target) ? ['V7', I] : [target, 'V7', I];
  }
  if (fn === 'dominant' || p.to.degree === 5 || p.to.degree === 7) return [I];
  if (fn === 'predominant') return ['V7', I];
  // A tonic-function pivot: on through a pre-dominant.
  return [to.mode === 'major' ? 'ii6' : 'iv', 'V7', I];
}

/**
 * A short modulation through the pivot, in the progression builder's syntax: the old key's tonic, the new
 * key's label, the pivot as both numerals (old=new), then a cadence in the new key: `C: I G: vi=ii V7 I`.
 */
export function pivotModulation(from: KeyContext, to: KeyContext, p: Pivot): string {
  const I = from.mode === 'major' ? 'I' : 'i';
  // The old tonic is the pivot itself: hear the old key's V first.
  const opening = p.from.degree === 1 && p.from.applied === undefined ? [I, 'V'] : [I];
  return [
    keyLabel(from),
    ...opening,
    keyLabel(to),
    `${p.from.text}=${p.to.text}`,
    ...cadenceAfter(p, to),
  ].join(' ');
}

/** "vi in C major = ii in G major" for a pivot, in words. */
export function pivotText(from: KeyContext, to: KeyContext, p: Pivot): string {
  const spelled =
    p.kind === 'enharmonic' ? ` (${p.toChord.tones.map(formatPitchName).join('–')})` : '';
  return `${p.from.text} in ${formatKey(from)} = ${p.to.text} in ${formatKey(to)}${spelled}`;
}
