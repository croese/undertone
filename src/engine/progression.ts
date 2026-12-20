/**
 * Harmonic progression and function (book ch. 9, M6a): what each chord does in a key, the harmonic
 * flowchart of usual next chords, the circle-of-fifths progression, and reading a progression written as
 * Roman numerals ("I vi ii6 V7 I").
 *
 * Functions follow book §9.4: tonic (I), tonic prolongation (vi, iii), pre-dominant (IV, ii) and dominant
 * (V, vii°). The flowchart moves T → (TP) → PD → D → T. Its two named exceptions are allowed too: the
 * plagal IV → I and the deceptive V → vi. A cadential I⁶₄ before V is part of the dominant (§9.4, 16.3).
 * The Neapolitan and augmented sixths (ch. 20–21) are chromatic pre-dominants that lead to V.
 * Secondary chords (ch. 17–18) are dominants of their target, so they lead to it (or to the cadential
 * I⁶₄ when the target is V, or along a chain of secondary dominants).
 */
import type { ChordId } from './chord';
import { leadingToneOf } from './voiceLeading';
import { formatKey, type KeyContext, keyLabel, parseKeyLabel, sameKey } from './key';
import {
  formatPitchName,
  mod,
  type Pitch,
  type PitchName,
  pitchClass,
  samePitchName,
} from './pitch';
import {
  diatonicChord,
  parseRoman,
  type RomanAnalysis,
  romanNumeral,
  secondaryChord,
  tonicizableDegrees,
} from './roman';
import {
  augmentedSixthTendency,
  dominantTendency,
  type Tendency,
  voiceProgression,
  type VoicingOptions,
} from './voicing';

export type HarmonicFunction = 'tonic' | 'tonicProlongation' | 'predominant' | 'dominant';

export const FUNCTION_NAMES: Record<HarmonicFunction, string> = {
  tonic: 'tonic',
  tonicProlongation: 'tonic prolongation',
  predominant: 'pre-dominant',
  dominant: 'dominant',
};

/** Function by the root's scale degree (book §9.4). */
const BY_DEGREE: Record<number, HarmonicFunction> = {
  1: 'tonic',
  2: 'predominant',
  3: 'tonicProlongation',
  4: 'predominant',
  5: 'dominant',
  6: 'tonicProlongation',
  7: 'dominant',
};

/** Is this the cadential six-four: a tonic triad in second inversion (§16.3)? */
export function isCadentialSixFour(a: RomanAnalysis): boolean {
  return a.applied === undefined && a.degree === 1 && a.figures.join('/') === '6/4';
}

/**
 * A chord's harmonic function in a key, or null where the book's flowchart doesn't place it: the
 * subtonic VII in minor (which works as V/III, or in popular music as a dominant substitute, §9.6).
 * Secondary chords are dominants (of their target). With `next`, a cadential I⁶₄ going to V is dominant.
 */
export function harmonicFunction(a: RomanAnalysis, next?: RomanAnalysis): HarmonicFunction | null {
  if (a.applied !== undefined) return 'dominant';
  // The Neapolitan and the augmented sixths are chromatic pre-dominants (book §21.8).
  if (isChromaticPredominant(a)) return 'predominant';
  if (isCadentialSixFour(a) && next?.degree === 5 && next.applied === undefined) return 'dominant';
  if (a.degree === 7 && a.numeral === 'VII') return null;
  return BY_DEGREE[a.degree] ?? null;
}

/**
 * The flowchart's usual next chords from a diatonic chord, by scale degree (book §9.4.1): I goes anywhere;
 * iii → vi or IV; vi → ii or IV; IV → ii, V or vii° (or back to I, plagal); ii → V or vii°; V → I (or vi,
 * deceptive); vii° → I. A cadential I⁶₄ goes to V.
 */
export const FLOWCHART: Record<number, readonly number[]> = {
  1: [2, 3, 4, 5, 6, 7],
  3: [6, 4],
  6: [2, 4],
  4: [2, 5, 7, 1],
  2: [5, 7],
  5: [1, 6],
  7: [1],
};

/** The Neapolitan or an augmented sixth (book §21.8). */
export const isChromaticPredominant = (a: RomanAnalysis) =>
  a.chromatic === 'neapolitan' || a.chromatic === 'augmentedSixth';

/** Why a step from one chord to the next goes against the flowchart, or null if it's a usual one. */
export function flowchartIssue(from: RomanAnalysis, to: RomanAnalysis): string | null {
  // A secondary chord resolves to its target; a chord may move to a secondary chord of a chord it could
  // move to (V/V stands in front of V, so ii → V/V is as usual as ii → V).
  if (from.applied !== undefined) {
    const target = targetDegreeOf(from);
    if (to.applied === undefined && target === to.degree) return null;
    // Its target V may be delayed by the cadential I⁶₄ (V7/V → I⁶₄ → V, §16.3).
    if (target === 5 && isCadentialSixFour(to)) return null;
    // A chain of secondary dominants (book ch. 17): V7/vi → V7/ii → V7/V → V, each target a 5th below the last.
    const next = targetDegreeOf(to);
    if (from.numeral === 'V' && target !== undefined && next === fifthBelow(target)) return null;
    return `${from.text} usually resolves to ${from.applied}.`;
  }
  // A chromatic pre-dominant leads to V: directly, through the cadential I⁶₄ (the usual way for Ger+6, which
  // would otherwise make parallel 5ths), or through a secondary chord of V (N6 → vii°7/V → V).
  if (isChromaticPredominant(from)) {
    const toV =
      (to.degree === 5 && to.applied === undefined) ||
      isCadentialSixFour(to) ||
      targetDegreeOf(to) === 5 ||
      (isChromaticPredominant(to) && from.text !== to.text);
    return toV || from.text === to.text ? null : `${from.text} leads to V (or the cadential I6/4).`;
  }
  // Any chord but a dominant may go on to one: a pre-dominant comes after tonic, prolongation or another
  // pre-dominant.
  if (isChromaticPredominant(to)) {
    return from.degree === 5 || from.degree === 7
      ? `${from.text} → ${to.text} goes against the usual flow (dominant → pre-dominant).`
      : null;
  }
  const toDegree = to.applied === undefined ? to.degree : targetDegreeOf(to);
  if (isCadentialSixFour(from)) {
    return to.degree === 5 && to.applied === undefined
      ? null
      : `The cadential ${from.text} goes to V.`;
  }
  if (toDegree === undefined) return null;
  if (from.degree === toDegree && to.applied === undefined) return null; // a chord repeated or re-voiced
  if (from.degree === 1) return null;
  // Minor's subtonic VII leads to III (§9.4.1), as V/III; vii° leads home.
  if (isSubtonic(from)) {
    return toDegree === 3 ? null : `In the minor flowchart, ${from.text} leads to III.`;
  }
  const usual = FLOWCHART[from.degree] ?? [];
  if (usual.includes(toDegree)) return null;
  // A pre-dominant may go to the cadential I⁶₄, which belongs to the dominant.
  if ((from.degree === 2 || from.degree === 4) && isCadentialSixFour(to)) return null;
  return `${from.text} → ${to.text} goes against the usual flow (${FUNCTION_NAMES[BY_DEGREE[from.degree] ?? 'tonic']} → ${FUNCTION_NAMES[BY_DEGREE[toDegree] ?? 'tonic']}).`;
}

/** The degree a 5th below another: 6 → 2, 2 → 5. */
const fifthBelow = (degree: number) => ((degree + 2) % 7) + 1;

/** Minor's subtonic VII (not a borrowed ♭VII in major, which popular music uses freely, §9.6). */
const isSubtonic = (a: RomanAnalysis) =>
  a.degree === 7 && a.numeral === 'VII' && a.chromatic === undefined;

const NUMERAL_DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** The degree of a secondary chord's target ("V" in V7/V → 5). */
function targetDegreeOf(a: RomanAnalysis): number | undefined {
  if (a.applied === undefined) return undefined;
  const numeral = /(VII|VI|V|IV|III|II|I)$/i.exec(a.applied)?.[1];
  return numeral ? NUMERAL_DEGREES.indexOf(numeral.toUpperCase()) + 1 : undefined;
}

/** The circle-of-fifths progression (book §9.1): roots fall by fifths through every degree, I to I. */
export function circleOfFifths(key: KeyContext): ChordId[] {
  return [1, 4, 7, 3, 6, 2, 5, 1].map((degree) =>
    // In minor the circle passes through the subtonic VII (it's on its way to III), not vii°.
    key.mode === 'minor' && degree === 7
      ? (parseRoman('VII', key) as ChordId)
      : diatonicChord(key, degree),
  );
}

export interface ProgressionChord {
  /** The numeral as written (the new key's, for a pivot). */
  text: string;
  chord: ChordId;
  analysis: RomanAnalysis;
  /** Length in beats (written `V7:2`); 1 when not given. */
  beats: number;
  /** The key the chord is in (M6c: a progression can change key). */
  key: KeyContext;
  /**
   * A pivot chord (M6c, book §22.4): how it reads in the key before the change. Written `vi=ii` right after
   * the new key's label: the old key's numeral, then the new key's.
   */
  pivot?: { key: KeyContext; text: string; analysis: RomanAnalysis; chord: ChordId };
}

export type ParsedProgression =
  { ok: true; chords: ProgressionChord[] } | { ok: false; error: string; index: number };

/** "G:" or "G:ii": a key label, maybe with the first chord after it attached. Not "V7:2" (a length). */
const KEY_TOKEN = /^([A-Ga-g](?:bb|𝄫|𝄪|♯|♭|#|b|x)?):(.*)$/;

/**
 * Reads a progression written as Roman numerals separated by spaces or dashes: "I vi ii6 V7 I",
 * "I–IV–V7/V–V". A chord may carry a length in beats: "I:2". Bar lines ("|") are ignored.
 *
 * Key changes (M6c): a key label ("G:", "f♯:", minor in lower case) puts the chords after it in that key.
 * Right after a label, `vi=ii` is a pivot: vi in the old key and ii in the new one, the same chord (or, for
 * an enharmonic pivot, the same sound: "Ger+6=V7"). The first label may also set the starting key.
 */
export function parseProgression(text: string, key: KeyContext): ParsedProgression {
  const raw = text.split(/[\s|–—,-]+/).filter((t) => t.length > 0);
  // Split "G:ii" into "G:" and "ii".
  const tokens: string[] = [];
  for (const t of raw) {
    const m = KEY_TOKEN.exec(t);
    if (m && !/^\d/.test(m[2] ?? '')) {
      tokens.push(`${m[1] ?? ''}:`);
      if (m[2]) tokens.push(m[2]);
    } else tokens.push(t);
  }
  const chords: ProgressionChord[] = [];
  let current = key;
  /** The key before the label just read, while a pivot may still follow. */
  let changedFrom: KeyContext | null = null;
  for (const [index, token] of tokens.entries()) {
    if (token.endsWith(':') && KEY_TOKEN.test(token)) {
      const next = parseKeyLabel(token);
      if (!next) return { ok: false, error: `"${token}" isn't a key.`, index };
      changedFrom = current;
      current = next;
      continue;
    }
    const m = /^(.*?)(?::(\d+(?:\.\d+)?))?$/.exec(token);
    const written = m?.[1] ?? token;
    const beats = m?.[2] ? Number(m[2]) : 1;
    if (!(beats > 0 && beats <= 16)) {
      return { ok: false, error: `"${token}": a chord lasts 1 to 16 beats.`, index };
    }
    const eq = written.indexOf('=');
    const oldText = eq >= 0 ? written.slice(0, eq) : undefined;
    const numeral = written.slice(eq + 1);
    const chord = parseRoman(numeral, current);
    const analysis = chord ? romanNumeral(chord, current) : null;
    if (!chord) {
      return { ok: false, error: `"${numeral}" isn't a Roman numeral this app knows.`, index };
    }
    if (!analysis) return { ok: false, error: unnamed(numeral, chord, current), index };
    let pivot: ProgressionChord['pivot'];
    if (oldText !== undefined) {
      if (!changedFrom) {
        return {
          ok: false,
          error: `"${written}": a pivot (old=new) goes right after the new key's label, as in "C: I G: vi=ii V7 I".`,
          index,
        };
      }
      const old = parseRoman(oldText, changedFrom);
      const oldAnalysis = old ? romanNumeral(old, changedFrom) : null;
      if (!old || !oldAnalysis) {
        return {
          ok: false,
          error: `"${oldText}" isn't a chord of ${formatKey(changedFrom)}.`,
          index,
        };
      }
      const pcs = (c: ChordId) =>
        [...new Set(c.tones.map(pitchClass))].sort((a, b) => a - b).join(',');
      if (pcs(old) !== pcs(chord)) {
        return {
          ok: false,
          error: `"${written}": ${oldText} in ${formatKey(changedFrom)} is ${old.symbol}, but ${numeral} in ${formatKey(current)} is ${chord.symbol}. A pivot is one chord in both keys.`,
          index,
        };
      }
      // Spelled the same in both keys, it is the same chord, so it has the same bass: "vi=ii6" is two
      // inversions. An enharmonic pivot (Ger+6=V7) keeps its own spellings, and is checked by sound only.
      const names = (c: ChordId) =>
        c.tones
          .map((t) => `${t.letter}${String(t.accidental)}`)
          .sort()
          .join(',');
      if (names(old) === names(chord) && !samePitchName(old.bass, chord.bass)) {
        return {
          ok: false,
          error: `"${written}": ${oldText} has ${formatPitchName(old.bass)} in the bass, but ${numeral} has ${formatPitchName(chord.bass)}. A pivot is one chord, so write the same inversion in both keys.`,
          index,
        };
      }
      pivot = { key: changedFrom, text: oldText, analysis: oldAnalysis, chord: old };
    }
    changedFrom = null;
    chords.push({
      text: numeral,
      chord,
      analysis,
      beats,
      key: current,
      ...(pivot ? { pivot } : {}),
    });
  }
  const last = chords[chords.length - 1];
  if (last && last.key.mode === 'minor') {
    const picardy = picardyReading(last.chord, last.key);
    if (picardy) chords[chords.length - 1] = { ...last, analysis: picardy };
  }
  return { ok: true, chords };
}

/**
 * Writes chords back as text `parseProgression` reads in `start`: a key label where the key changes (and
 * on the first chord, when the key changes later), a pivot as old=new, a length after a colon. Removing a
 * chord from a parsed progression and writing it out keeps every other chord in its key; a pivot with no
 * chord of its old key left before it loses its old reading ("A: ii V7 I").
 */
export function formatProgression(
  chords: readonly Pick<ProgressionChord, 'text' | 'beats' | 'key' | 'pivot'>[],
  start: KeyContext,
): string {
  const out: string[] = [];
  let current = start;
  // A progression that changes key names its first key too, so it reads the same in any key.
  const labelFirst = changesKey(chords);
  for (const [i, c] of chords.entries()) {
    const changed = !sameKey(c.key, current);
    if (changed || (i === 0 && labelFirst)) out.push(keyLabel(c.key));
    // A pivot keeps its old reading only while a chord of the old key is still before it; with none left,
    // the old key would be named nowhere and the label "vi=" could not be read.
    const before = chords[i - 1];
    const keepsPivot =
      changed && c.pivot !== undefined && before !== undefined && sameKey(before.key, c.pivot.key);
    const numeral = keepsPivot && c.pivot ? `${c.pivot.text}=${c.text}` : c.text;
    out.push(c.beats === 1 ? numeral : `${numeral}:${String(c.beats)}`);
    current = c.key;
  }
  return out.join(' ');
}

/** Does the progression change key? */
export function changesKey(chords: readonly Pick<ProgressionChord, 'key'>[]): boolean {
  const first = chords[0];
  return first !== undefined && chords.some((c) => !sameKey(c.key, first.key));
}

/**
 * A major tonic ending a minor-key progression is the Picardy third (book §19.5), I, not the V/iv it
 * would be anywhere else.
 */
export function picardyReading(chord: ChordId, key: KeyContext): RomanAnalysis | null {
  if (key.mode !== 'minor' || chord.quality !== 'maj' || !samePitchName(chord.root, key.tonic)) {
    return null;
  }
  const figures = chord.figuredBass === '' ? [] : chord.figuredBass.split('/');
  return {
    degree: 1,
    numeral: 'I',
    qualityMark: '',
    figures,
    chromatic: 'mixture',
    text: `I${chord.figuredBass}`,
  };
}

/** Why a numeral that builds a chord still has no name in the key. */
function unnamed(numeral: string, chord: ChordId, key: KeyContext): string {
  const target = /\/([IViv]+)$/.exec(numeral)?.[1];
  if (/^viiø/.test(numeral) && target && target === target.toLowerCase()) {
    return `"${numeral}": viiø7 only goes to a major chord (book 18.1). Try vii°7/${target}.`;
  }
  return `"${numeral}" would be ${chord.symbol}, which has no Roman numeral in ${formatKey(key)}.`;
}

/**
 * What a chord's tendency tones are, from its analysis: a dominant's (V, V7, vii°, vii°7, diatonic or
 * secondary) leading tone and 7th, an augmented sixth's ♯4̂ and ♭6̂, the Neapolitan's doubled bass (book
 * §17–21, §27.1). Other chords have none here; `voiceProgression` still lets any 7th fall.
 */
export function chordTendency(
  c: Pick<ProgressionChord, 'chord' | 'analysis'> & { key?: KeyContext },
): Tendency | undefined {
  if (c.analysis.applied !== undefined || leadingToneOf(c.chord, c.analysis))
    return dominantTendency(c.chord);
  if (c.analysis.chromatic === 'augmentedSixth') return augmentedSixthTendency(c.chord);
  if (c.analysis.chromatic === 'neapolitan') {
    // ♭2̂ falls (to 1̂ or the leading tone), never up to ♮2̂ in an upper voice; N⁶ doubles its bass, 4̂.
    return { lowered: c.chord.root, ...(c.chord.inversion === 1 ? { doubled: c.chord.bass } : {}) };
  }
  // A borrowed chord's ♭6̂ falls by step when it can (book §29.2).
  if (c.analysis.chromatic === 'mixture' && c.key?.mode === 'major') {
    const flat6 = mod(pitchClass(c.key.tonic) + 8, 12);
    const tone = c.chord.tones.find((t) => pitchClass(t) === flat6);
    if (tone) return { falls: tone };
  }
  return undefined;
}

/**
 * A progression in four parts, its chromatic chords' tendency tones resolved (see `chordTendency`); a
 * progression of diatonic chords is voiced as `voiceProgression` always has.
 */
export function voiceAnalysed(
  chords: readonly (Pick<ProgressionChord, 'chord' | 'analysis'> & { key?: KeyContext })[],
  topOfLast?: PitchName,
  options?: VoicingOptions,
): Pitch[][] {
  const tendencies = chords.map(chordTendency);
  return voiceProgression(
    chords.map((c) => c.chord),
    topOfLast,
    tendencies.some((t) => t !== undefined) ? tendencies : undefined,
    options,
  );
}

export interface PaletteGroup {
  name: string;
  chords: ProgressionChord[];
}

/** Inversions worth a button of their own: the first-inversion chords and the cadential six-four. */
const PALETTE_INVERSIONS: [degree: number, seventh: boolean, inversion: number][] = [
  [1, false, 1],
  [2, false, 1],
  [4, false, 1],
  [1, false, 2],
  [5, true, 1],
  [5, true, 3],
];

/** Major keys' borrowed chords from the parallel minor (book §19.2–19.3). */
const PALETTE_BORROWED = ['iv', 'ii°', 'iiø7', '♭III', '♭VI', '♭VII', 'vii°7'];

/** The chromatic pre-dominants (book ch. 20–21); EnGer+6 belongs to major keys only. */
const PALETTE_CHROMATIC_PREDOMINANTS = ['N6', 'It+6', 'Fr+6', 'Ger+6', 'EnGer+6'];

/**
 * The chords the progression builder offers as buttons, in groups: the diatonic triads, the diatonic
 * sevenths on 2̂, 5̂ and 7̂, common inversions, secondary dominants and leading-tone chords of every chord
 * that can be tonicized (only where they aren't also diatonic, so each button names one thing), the
 * Neapolitan and augmented sixths and, in a major key, chords borrowed from minor. Each chord's `text` is its numeral as the app writes it, and
 * reads back through `parseProgression`.
 */
export function progressionPalette(key: KeyContext): PaletteGroup[] {
  const entry = (chord: ChordId | null): ProgressionChord | null => {
    const analysis = chord && romanNumeral(chord, key);
    return chord && analysis ? { text: analysis.text, chord, analysis, beats: 1, key } : null;
  };
  const group = (name: string, chords: (ChordId | null)[]): PaletteGroup => ({
    name,
    chords: chords.map(entry).filter((c): c is ProgressionChord => c !== null),
  });
  const secondary = (type: 'V7' | 'vii°7') =>
    tonicizableDegrees(key)
      .map((d) => secondaryChord(key, d, type))
      .filter((c) => romanNumeral(c, key)?.applied !== undefined);
  const groups = [
    group(
      'Triads',
      [1, 2, 3, 4, 5, 6, 7].map((d) => diatonicChord(key, d)),
    ),
    group(
      'Seventh chords',
      [2, 5, 7].map((d) => diatonicChord(key, d, true)),
    ),
    group(
      'Inversions',
      PALETTE_INVERSIONS.map(([d, seventh, inv]) => diatonicChord(key, d, seventh, inv)),
    ),
    group('Secondary dominants', secondary('V7')),
    group('Secondary leading-tone chords', secondary('vii°7')),
    group(
      'Neapolitan and augmented sixths',
      PALETTE_CHROMATIC_PREDOMINANTS.map((t) => parseRoman(t, key)),
    ),
  ];
  if (key.mode === 'major') {
    groups.push(
      group(
        'Borrowed from minor',
        PALETTE_BORROWED.map((t) => parseRoman(t, key)),
      ),
    );
  } else {
    // Minor's subtonic VII (§9.6), next to its raised-7̂ vii°.
    const triads = groups[0];
    const subtonic = entry(parseRoman('VII', key));
    if (triads && subtonic) triads.chords.push(subtonic);
  }
  return groups.filter((g) => g.chords.length > 0);
}
