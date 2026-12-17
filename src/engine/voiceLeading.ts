/**
 * The voice-leading checker (M7, book ch. 26–27): four voices through a progression, checked against the
 * part-writing rules of common-practice chorale style. Each finding names the rule, the chord (or the two
 * chords of a motion), the voices and the notes, so the UI can mark it on the staff and explain it.
 *
 * Sources: book §26.3 (objectionable parallels), §26.5 (melody), §26.6 (spacing), §26.7–26.9 and §26.12
 * (doubling), §26.11 (six-four chords), §27.1–27.4 (sevenths, V7–I, vii°7). The book gives its voice ranges
 * only in a figure, so the ranges (and the tenor–bass limit of a 12th) follow Open Music Theory §1.19 (the bass
 * to E2); hidden
 * 5ths and octaves, overlap and unequal 5ths, which the book doesn't cover, follow common textbook practice
 * (DECISIONS "M7 decisions").
 *
 * Errors fail an answer; warnings are style advice (DECISIONS "M7 decisions"). A caller can pass the rules it
 * wants (a chapter turns on only the rules it has taught).
 */
import { type ChordId, identifyChord, isAugmentedSixth, isSeventhChord } from './chord';
import { intervalBetween, simpleNumber } from './interval';
import type { KeyContext } from './key';
import {
  formatPitch,
  formatPitchName,
  mod,
  type Pitch,
  pitchClass,
  type PitchName,
  pitchToMidi,
  staffStep,
} from './pitch';
import { type RomanAnalysis, romanNumeral } from './roman';

/** The four voices, bass first: the order of `FourVoices`. */
export const VOICE_NAMES = ['bass', 'tenor', 'alto', 'soprano'] as const;
export type VoiceName = (typeof VOICE_NAMES)[number];

/** One chord's four voices, bass first: [bass, tenor, alto, soprano]. */
export type FourVoices = readonly [Pitch, Pitch, Pitch, Pitch];

/** A chord as written in four parts, with its reading when the caller knows it (a drill's numerals). */
export interface VoicedChord {
  voices: FourVoices;
  chord?: ChordId;
  analysis?: RomanAnalysis | null;
}

export type Severity = 'error' | 'warning';

export type RuleId =
  | 'range'
  | 'spacing'
  | 'bassSpacing'
  | 'crossing'
  | 'overlap'
  | 'parallelFifths'
  | 'parallelOctaves'
  | 'hidden'
  | 'unequalFifths'
  | 'augmentedMelodic'
  | 'largeLeap'
  | 'chordTones'
  | 'incomplete'
  | 'omittedFifth'
  | 'doubledLeadingTone'
  | 'doubledSeventh'
  | 'doubling'
  | 'leadingTone'
  | 'leadingToneInner'
  | 'seventh'
  | 'sixFour';

export interface RuleInfo {
  severity: Severity;
  /** A short name for the rule, for lists and the "find the error" choices. */
  name: string;
  /** The book section that teaches it. */
  section: string;
}

export const RULES: Readonly<Record<RuleId, RuleInfo>> = {
  range: { severity: 'error', name: 'Out of range', section: '26.4' },
  spacing: { severity: 'error', name: 'Spacing (more than an octave)', section: '26.6' },
  bassSpacing: { severity: 'warning', name: 'Tenor and bass far apart', section: '26.6' },
  crossing: { severity: 'error', name: 'Voice crossing', section: '26.6' },
  overlap: { severity: 'warning', name: 'Voice overlap', section: '26.6' },
  parallelFifths: { severity: 'error', name: 'Parallel 5ths', section: '26.3' },
  parallelOctaves: { severity: 'error', name: 'Parallel octaves', section: '26.3' },
  hidden: { severity: 'warning', name: 'Hidden 5th or octave', section: '26.3' },
  unequalFifths: { severity: 'warning', name: 'Diminished 5th to perfect 5th', section: '26.3' },
  augmentedMelodic: { severity: 'error', name: 'Augmented melodic interval', section: '26.5' },
  largeLeap: { severity: 'warning', name: 'Leap of a 7th or more than an octave', section: '26.5' },
  chordTones: { severity: 'error', name: 'Wrong note in the chord', section: '26.7' },
  incomplete: { severity: 'error', name: 'Missing root, 3rd or 7th', section: '26.7' },
  omittedFifth: { severity: 'warning', name: 'Missing 5th in an inversion', section: '26.8' },
  doubledLeadingTone: { severity: 'error', name: 'Doubled leading tone', section: '26.8' },
  doubledSeventh: { severity: 'error', name: 'Doubled 7th', section: '27.1' },
  doubling: { severity: 'warning', name: 'Doubling', section: '26.12' },
  leadingTone: { severity: 'error', name: 'Unresolved leading tone', section: '26.5' },
  leadingToneInner: {
    severity: 'warning',
    name: 'Leading tone in an inner voice',
    section: '27.3',
  },
  seventh: { severity: 'error', name: 'Unresolved 7th', section: '27.1' },
  sixFour: { severity: 'warning', name: 'Six-four chord', section: '26.11' },
};

/** Every rule: chapter 27 and later check them all. */
export const ALL_RULES: readonly RuleId[] = Object.keys(RULES) as RuleId[];

/** The rules of chapter 26 (triads): everything but the seventh-chord rules. */
export const TRIAD_RULES: readonly RuleId[] = ALL_RULES.filter(
  (r) => r !== 'seventh' && r !== 'doubledSeventh',
);

export interface Violation {
  rule: RuleId;
  severity: Severity;
  /** The chord where it shows: for a motion, the chord it moves *to*. 0-based. */
  chord: number;
  /** For a motion between two chords, the chord it moves from (`chord - 1`). */
  from?: number;
  /** The voices involved. */
  voices: VoiceName[];
  message: string;
}

/**
 * Voice ranges, as [lowest, highest] MIDI notes: Open Music Theory §1.19's, with the bass down to E2 (as in
 * Bach's chorales and most textbooks; OMT stops at F2).
 */
export const VOICE_RANGES: Readonly<Record<VoiceName, readonly [number, number]>> = {
  bass: [40, 62], // E2–D4
  tenor: [48, 67], // C3–G4
  alto: [55, 74], // G3–D5
  soprano: [60, 79], // C4–G5
};

const RANGE_TEXT: Readonly<Record<VoiceName, string>> = {
  bass: 'E2–D4',
  tenor: 'C3–G4',
  alto: 'G3–D5',
  soprano: 'C4–G5',
};

const OCTAVE = 12;
const TWELFTH = 19;

interface Reading {
  chord: ChordId | null;
  analysis: RomanAnalysis | null;
}

function readingOf(c: VoicedChord, key: KeyContext): Reading {
  if (c.chord) return { chord: c.chord, analysis: c.analysis ?? romanNumeral(c.chord, key) };
  const chord = identifyChord([...c.voices], key)[0] ?? null;
  return { chord, analysis: chord ? romanNumeral(chord, key) : null };
}

const pcOf = (p: PitchName) => pitchClass(p);
const midi = (p: Pitch) => pitchToMidi(p);
const name = (v: number) => VOICE_NAMES[v] as VoiceName;
const notes = (ps: readonly Pitch[]) => ps.map(formatPitch).join('–');
const chordNo = (i: number) => `chord ${String(i + 1)}`;

/** A perfect interval class between two pitches, spelled: 5 for a (compound) P5, 8 for P8/P1, else null. */
function perfect(a: Pitch, b: Pitch): 5 | 8 | null {
  const i = intervalBetween(a, b);
  if (i.quality !== 'P') return null;
  const n = simpleNumber(i.number);
  return n === 5 ? 5 : n === 1 || n === 8 ? 8 : null;
}

function isDiminishedFifth(a: Pitch, b: Pitch): boolean {
  const i = intervalBetween(a, b);
  return i.quality === 'd' && simpleNumber(i.number) === 5;
}

/**
 * The leading tone of a dominant-function chord and the note it leads to: the 3rd of V, V7 or a secondary
 * dominant, the root of vii°, vii°7 or viiø7 (diatonic or secondary). Null for other chords.
 */
export function leadingToneOf(
  chord: ChordId,
  analysis: RomanAnalysis | null,
): { leadingTone: PitchName; target: number } | null {
  if (!analysis || analysis.chromatic === 'augmentedSixth' || isAugmentedSixth(chord.quality))
    return null;
  const dominant = ['maj', 'dom7', 'aug'].includes(chord.quality);
  const leading = ['dim', 'dim7', 'hdim7'].includes(chord.quality);
  const secondary = analysis.applied !== undefined;
  const diatonic = analysis.chromatic === undefined || analysis.chromatic === 'mixture';
  let leadingTone: PitchName | undefined;
  if (
    dominant &&
    (secondary || (diatonic && analysis.degree === 5) || analysis.chromatic === 'augmentedDominant')
  )
    leadingTone = chord.tones[1];
  else if (leading && (secondary || (diatonic && analysis.degree === 7)))
    leadingTone = chord.tones[0];
  if (!leadingTone) return null;
  return { leadingTone, target: mod(pcOf(leadingTone) + 1, 12) };
}

/** The four kinds of six-four chord (book §26.11, §16.3), or null when it is none of them. */
export type SixFourKind = 'cadential' | 'passing' | 'pedal' | 'arpeggiated';

/**
 * Which kind of six-four chord the middle chord is, from the chords around it: cadential (a V in root
 * position follows over the same bass), pedal (the same bass before and after, the chords around it the
 * same), passing (the bass passes through it by step) or arpeggiated (the chord before is the same chord
 * with another note in the bass).
 */
export function sixFourKind(
  prev: { bass: Pitch; chord: ChordId | null } | undefined,
  here: { bass: Pitch; chord: ChordId },
  next: { bass: Pitch; chord: ChordId | null; analysis: RomanAnalysis | null } | undefined,
): SixFourKind | null {
  const bass = midi(here.bass);
  if (
    next?.chord &&
    next.chord.inversion === 0 &&
    pcOf(next.chord.root) === pcOf(here.bass) &&
    ['maj', 'dom7'].includes(next.chord.quality) &&
    (next.analysis?.degree === 5 || next.analysis?.applied !== undefined)
  )
    return 'cadential';
  if (prev && next) {
    const [p, n] = [midi(prev.bass), midi(next.bass)];
    if (p === bass && n === bass) return 'pedal';
    const [up, down] = [bass - p, n - bass];
    if (Math.abs(up) <= 2 && Math.abs(down) <= 2 && up !== 0 && Math.sign(up) === Math.sign(down))
      return 'passing';
  }
  if (
    prev?.chord &&
    pcOf(prev.chord.root) === pcOf(here.chord.root) &&
    prev.chord.quality === here.chord.quality &&
    midi(prev.bass) !== bass
  )
    return 'arpeggiated';
  return null;
}

/** Check one chord on its own: range, spacing, crossing, chord tones, doubling. */
function checkChord(
  i: number,
  v: FourVoices,
  r: Reading,
  around: { prev?: Reading; next?: Reading },
  out: Violation[],
): void {
  const where = chordNo(i);
  v.forEach((p, k) => {
    const [lo, hi] = VOICE_RANGES[name(k)];
    const m = midi(p);
    if (m < lo || m > hi) {
      out.push({
        rule: 'range',
        severity: RULES.range.severity,
        chord: i,
        voices: [name(k)],
        message: `In ${where}, the ${name(k)}'s ${formatPitch(p)} is ${m < lo ? 'below' : 'above'} its range (${RANGE_TEXT[name(k)]}).`,
      });
    }
  });
  for (let k = 0; k < 3; k++) {
    const [lower, upper] = [v[k] as Pitch, v[k + 1] as Pitch];
    if (midi(upper) < midi(lower)) {
      out.push({
        rule: 'crossing',
        severity: RULES.crossing.severity,
        chord: i,
        voices: [name(k), name(k + 1)],
        message: `In ${where}, the ${name(k + 1)} (${formatPitch(upper)}) is below the ${name(k)} (${formatPitch(lower)}): the voices cross. Keep each voice above the one below it.`,
      });
    }
  }
  for (const k of [1, 2]) {
    const [lower, upper] = [v[k] as Pitch, v[k + 1] as Pitch];
    if (midi(upper) - midi(lower) > OCTAVE) {
      out.push({
        rule: 'spacing',
        severity: RULES.spacing.severity,
        chord: i,
        voices: [name(k), name(k + 1)],
        message: `In ${where}, the ${name(k + 1)} and ${name(k)} (${formatPitch(upper)}, ${formatPitch(lower)}) are more than an octave apart. Keep the upper voices within an octave of each other.`,
      });
    }
  }
  if (midi(v[1]) - midi(v[0]) > TWELFTH) {
    out.push({
      rule: 'bassSpacing',
      severity: RULES.bassSpacing.severity,
      chord: i,
      voices: ['bass', 'tenor'],
      message: `In ${where}, the tenor and bass (${formatPitch(v[1])}, ${formatPitch(v[0])}) are more than a 12th apart: the chord sounds hollow in the middle.`,
    });
  }

  const { chord, analysis } = r;
  if (!chord) return;
  const tones = chord.tones;
  const tonePcs = tones.map(pcOf);
  const counts = tonePcs.map((pc) => v.filter((p) => pitchClass(p) === pc).length);
  const strays = v.filter((p) => !tonePcs.includes(pitchClass(p)));
  if (strays.length > 0) {
    out.push({
      rule: 'chordTones',
      severity: RULES.chordTones.severity,
      chord: i,
      voices: v.flatMap((p, k) => (strays.includes(p) ? [name(k)] : [])),
      message: `In ${where}, ${strays.map(formatPitch).join(' and ')} ${strays.length > 1 ? 'are' : 'is'} not in ${analysis?.text ?? chord.symbol} (${tones.map(formatPitchName).join('–')}).`,
    });
    return;
  }
  const member = ['root', '3rd', '5th', '7th'];
  const seventh = isSeventhChord(chord.quality) && tones.length === 4;
  const essential = seventh ? [0, 1, 3] : [0, 1];
  const missingEssential = essential.filter((t) => counts[t] === 0);
  if (missingEssential.length > 0) {
    out.push({
      rule: 'incomplete',
      severity: RULES.incomplete.severity,
      chord: i,
      voices: [],
      message: `${where[0]?.toUpperCase() ?? ''}${where.slice(1)} has no ${missingEssential.map((t) => member[t]).join(' or ')}. Only the 5th may be left out.`,
    });
  } else if (counts[2] === 0 && chord.inversion !== 0) {
    out.push({
      rule: 'omittedFifth',
      severity: RULES.omittedFifth.severity,
      chord: i,
      voices: [],
      message: `${where[0]?.toUpperCase() ?? ''}${where.slice(1)} leaves out its 5th, but it isn't in root position. Leave out the 5th only in a root-position chord.`,
    });
  }

  const lt = leadingToneOf(chord, analysis);
  if (lt && v.filter((p) => pitchClass(p) === pcOf(lt.leadingTone)).length > 1) {
    out.push({
      rule: 'doubledLeadingTone',
      severity: RULES.doubledLeadingTone.severity,
      chord: i,
      voices: v.flatMap((p, k) => (pitchClass(p) === pcOf(lt.leadingTone) ? [name(k)] : [])),
      message: `In ${where}, the leading tone (${formatPitchName(lt.leadingTone)}) is doubled. It has to rise to the tonic, so two of them would make parallel octaves: double another note.`,
    });
    return;
  }
  if (seventh && (counts[3] ?? 0) > 1) {
    out.push({
      rule: 'doubledSeventh',
      severity: RULES.doubledSeventh.severity,
      chord: i,
      voices: v.flatMap((p, k) => (pitchClass(p) === tonePcs[3] ? [name(k)] : [])),
      message: `In ${where}, the 7th of ${analysis?.text ?? chord.symbol} is doubled. The 7th falls by step, so two of them would make parallel octaves.`,
    });
  }
  if (!seventh && missingEssential.length === 0)
    doublingCheck(i, chord, analysis, counts, around, out);
}

/** Doubling advice for a complete (or root-position, 5th-less) triad (book §26.7–26.8, §26.12). */
function doublingCheck(
  i: number,
  chord: ChordId,
  analysis: RomanAnalysis | null,
  counts: number[],
  around: { prev?: Reading; next?: Reading },
  out: Violation[],
): void {
  const doubled = counts.findIndex((c) => c >= 2);
  if (doubled < 0) return;
  const member = ['root', '3rd', '5th'][doubled] ?? '';
  const label = analysis?.text ?? chord.symbol;
  const where = chordNo(i);
  const warn = (message: string) => {
    out.push({
      rule: 'doubling',
      severity: RULES.doubling.severity,
      chord: i,
      voices: [],
      message,
    });
  };
  const diminished = chord.quality === 'dim';
  if (chord.inversion === 0) {
    if (doubled === 0 || diminished) return;
    // V–vi (V–VI in minor): the leading tone rises and the others fall, so vi doubles its 3rd (§26.7).
    const prev = around.prev;
    const deceptive =
      doubled === 1 &&
      analysis?.degree === 6 &&
      prev?.analysis?.degree === 5 &&
      prev.analysis.applied === undefined;
    if (deceptive) return;
    warn(
      `${label} in ${where} doubles its ${member}. A root-position triad usually doubles its root (the bass).`,
    );
  } else if (chord.inversion === 1) {
    const consecutive = around.prev?.chord?.inversion === 1 || around.next?.chord?.inversion === 1;
    if (diminished && doubled !== 1) {
      warn(
        `${label} in ${where} doubles its ${member}. A diminished triad in first inversion doubles its 3rd, the bass.`,
      );
    } else if (!diminished && doubled === 1 && !consecutive) {
      warn(
        `${label} in ${where} doubles its bass, the 3rd. A first-inversion triad usually doubles its root or 5th.`,
      );
    }
  } else if (chord.inversion === 2 && doubled !== 2) {
    warn(`${label} in ${where} doubles its ${member}. A six-four chord doubles its bass, the 5th.`);
  }
}

/** Check the motion from chord i-1 to chord i. */
function checkMotion(
  i: number,
  a: FourVoices,
  b: FourVoices,
  ra: Reading,
  rb: Reading,
  out: Violation[],
): void {
  const where = `from ${chordNo(i - 1)} to ${chordNo(i)}`;
  const flagged = new Set<string>();
  for (let x = 0; x < 4; x++) {
    for (let y = x + 1; y < 4; y++) {
      const [a1, a2, b1, b2] = [a[x], a[y], b[x], b[y]] as [Pitch, Pitch, Pitch, Pitch];
      const [m1, m2] = [midi(b1) - midi(a1), midi(b2) - midi(a2)];
      if (m1 === 0 || m2 === 0) continue; // oblique or held: no parallels
      const before = perfect(a1, a2);
      const after = perfect(b1, b2);
      if (before !== null && before === after) {
        const rule = before === 5 ? 'parallelFifths' : 'parallelOctaves';
        const kind = before === 5 ? '5ths' : 'octaves';
        const contrary = Math.sign(m1) !== Math.sign(m2);
        out.push({
          rule,
          severity: RULES[rule].severity,
          chord: i,
          from: i - 1,
          voices: [name(x), name(y)],
          message: `${contrary ? 'Consecutive' : 'Parallel'} ${kind} between the ${name(x)} and ${name(y)} ${where} (${notes([a1, a2])} to ${notes([b1, b2])})${contrary ? ', in contrary motion' : ''}. Move one of the voices another way.`,
        });
        flagged.add(`${String(x)}-${String(y)}`);
      } else if (
        x === 0 &&
        isDiminishedFifth(a1, a2) &&
        after === 5 &&
        Math.sign(m1) === Math.sign(m2)
      ) {
        out.push({
          rule: 'unequalFifths',
          severity: RULES.unequalFifths.severity,
          chord: i,
          from: i - 1,
          voices: [name(x), name(y)],
          message: `A diminished 5th goes to a perfect 5th between the bass and ${name(y)} ${where} (${notes([a1, a2])} to ${notes([b1, b2])}). The diminished 5th wants to close in; with the bass, avoid opening it to a perfect 5th.`,
        });
      }
    }
  }
  // Hidden 5ths and octaves: the outer voices move the same way into a perfect interval, the soprano by leap.
  const [s1, s2, bb1, bb2] = [a[3], b[3], a[0], b[0]];
  const [ms, mb] = [midi(s2) - midi(s1), midi(bb2) - midi(bb1)];
  const into = perfect(bb2, s2);
  if (
    !flagged.has('0-3') &&
    into !== null &&
    ms !== 0 &&
    Math.sign(ms) === Math.sign(mb) &&
    Math.abs(ms) > 2 &&
    perfect(bb1, s1) !== into
  ) {
    out.push({
      rule: 'hidden',
      severity: RULES.hidden.severity,
      chord: i,
      from: i - 1,
      voices: ['bass', 'soprano'],
      message: `Hidden ${into === 5 ? '5th' : 'octave'} in the outer voices ${where}: bass and soprano move the same way into a perfect ${into === 5 ? '5th' : 'octave'} (${notes([bb2, s2])}), the soprano by leap. Approach it by step in the soprano.`,
    });
  }
  // Overlap: a voice moves past where its neighbour just was.
  for (let k = 0; k < 3; k++) {
    if (
      midi(b[k] as Pitch) > midi(a[k + 1] as Pitch) ||
      midi(b[k + 1] as Pitch) < midi(a[k] as Pitch)
    ) {
      out.push({
        rule: 'overlap',
        severity: RULES.overlap.severity,
        chord: i,
        from: i - 1,
        voices: [name(k), name(k + 1)],
        message: `The ${name(k)} and ${name(k + 1)} overlap ${where}: one moves past the note the other just left. Keep each voice on its side of its neighbour's last note.`,
      });
    }
  }
  // Melody: augmented intervals and wide leaps.
  for (let k = 0; k < 4; k++) {
    const [p, q] = [a[k] as Pitch, b[k] as Pitch];
    if (staffStep(p) === staffStep(q) && midi(p) === midi(q)) continue;
    const iv = intervalBetween(p, q);
    // A chromatic half step in one voice (G to G♯) is how chromatic notes are written, not a leap.
    if ((iv.quality === 'A' || iv.quality === 'AA') && iv.number > 1) {
      out.push({
        rule: 'augmentedMelodic',
        severity: RULES.augmentedMelodic.severity,
        chord: i,
        from: i - 1,
        voices: [name(k)],
        message: `The ${name(k)} moves by an augmented ${ordinalNumber(iv.number)} ${where} (${notes([p, q])}). Augmented melodic intervals are hard to sing: move by another interval.`,
      });
    } else if (iv.number === 7 || iv.number > 8) {
      out.push({
        rule: 'largeLeap',
        severity: RULES.largeLeap.severity,
        chord: i,
        from: i - 1,
        voices: [name(k)],
        message: `The ${name(k)} leaps a ${iv.number === 7 ? '7th' : 'more than an octave'} ${where} (${notes([p, q])}). Keep leaps to an octave or less, and not a 7th.`,
      });
    }
  }
  tendencyCheck(i, a, b, ra, rb, out);
}

function ordinalNumber(n: number): string {
  return n === 2 ? '2nd' : n === 3 ? '3rd' : `${String(n)}th`;
}

/** The leading tone and the 7th resolve (book §26.5, §27.1, §27.3). */
function tendencyCheck(
  i: number,
  a: FourVoices,
  b: FourVoices,
  ra: Reading,
  rb: Reading,
  out: Violation[],
): void {
  const [c, next] = [ra.chord, rb.chord];
  if (!c || !next) return;
  // The same chord again (V to V7, V7 to V⁶₅): its tendency tones may move within it.
  if (pcOf(c.root) === pcOf(next.root)) return;
  const where = `from ${chordNo(i - 1)} to ${chordNo(i)}`;
  const nextPcs = next.tones.map(pcOf);
  const lt = leadingToneOf(c, ra.analysis);
  if (lt && nextPcs.includes(lt.target)) {
    a.forEach((p, k) => {
      if (pitchClass(p) !== pcOf(lt.leadingTone)) return;
      const q = b[k] as Pitch;
      const step = midi(q) - midi(p);
      if (step === 1) return;
      // Held as a member of the next chord (V–Imaj7, V–iii): it isn't left unresolved.
      if (step === 0 && nextPcs.includes(pcOf(lt.leadingTone))) return;
      // Falling a chromatic half step to the next chord's 7th (V7/V–V7: F♯ to F; V⁶₅/V–V⁴₂ in the bass): the
      // line moves on to the next tendency tone, which then falls in turn.
      const nextSeventh =
        isSeventhChord(next.quality) && !isAugmentedSixth(next.quality) ? next.tones[3] : undefined;
      if (
        step === -1 &&
        q.letter === p.letter &&
        nextSeventh !== undefined &&
        pitchClass(q) === pcOf(nextSeventh)
      )
        return;
      const outer = k === 0 || k === 3;
      // In an inner voice the leading tone may fall a 3rd to 5̂ of V7–I, so I keeps its 5th (§27.3).
      const drop =
        !outer && (step === -3 || step === -4) && pitchClass(q) === mod(lt.target + 7, 12);
      if (drop) return;
      const rule = outer ? 'leadingTone' : 'leadingToneInner';
      out.push({
        rule,
        severity: RULES[rule].severity,
        chord: i,
        from: i - 1,
        voices: [name(k)],
        message: outer
          ? `The leading tone in the ${name(k)} (${formatPitch(p)}) doesn't rise to ${formatPitch(stepUp(p))} ${where}. In the bass or soprano it resolves up by half step.`
          : `The leading tone in the ${name(k)} (${formatPitch(p)}) doesn't rise to the tonic ${where}. In an inner voice it may also fall to 5̂, but it usually rises.`,
      });
    });
  }
  const seventh =
    isSeventhChord(c.quality) && !isAugmentedSixth(c.quality) ? c.tones[3] : undefined;
  if (seventh && ra.analysis?.chromatic !== 'augmentedSixth') {
    a.forEach((p, k) => {
      if (pitchClass(p) !== pcOf(seventh)) return;
      const q = b[k] as Pitch;
      const step = midi(q) - midi(p);
      const letters = staffStep(q) - staffStep(p);
      if (letters === -1 && (step === -1 || step === -2)) return;
      // Held into the next chord (ii7 into I⁶₄): it resolves later.
      if (step === 0) return;
      // V⁴₃–I⁶: the 7th may rise by step with the bass (§27.1, Mozart K. 331).
      const passing43 =
        c.inversion === 2 && letters === 1 && midi(b[0]) - midi(a[0]) > 0 && next.inversion === 1;
      if (passing43) return;
      out.push({
        rule: 'seventh',
        severity: RULES.seventh.severity,
        chord: i,
        from: i - 1,
        voices: [name(k)],
        message: `The 7th of ${ra.analysis?.text ?? c.symbol} in the ${name(k)} (${formatPitch(p)}) ${step > 0 ? 'rises' : 'leaps'} to ${formatPitch(q)} ${where}. A chord's 7th falls by step.`,
      });
    });
  }
}

/** The note a half step above, on the next letter. */
function stepUp(p: Pitch): Pitch {
  const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
  const index = letters.indexOf(p.letter);
  const letter = letters[(index + 1) % 7] as Pitch['letter'];
  const octave = p.octave + (index === 6 ? 1 : 0);
  const natural = pitchToMidi({ letter, accidental: 0, octave });
  return { letter, octave, accidental: pitchToMidi(p) + 1 - natural };
}

/**
 * Every rule broken by a progression in four parts, in order of the chords (and errors before warnings at
 * each chord). `rules` limits the check to some rules (a chapter's), default all.
 */
export function checkVoiceLeading(
  chords: readonly VoicedChord[],
  key: KeyContext,
  rules: readonly RuleId[] = ALL_RULES,
): Violation[] {
  const readings = chords.map((c) => readingOf(c, key));
  const out: Violation[] = [];
  chords.forEach((c, i) => {
    const r = readings[i] as Reading;
    checkChord(
      i,
      c.voices,
      r,
      {
        ...(readings[i - 1] ? { prev: readings[i - 1] } : {}),
        ...(readings[i + 1] ? { next: readings[i + 1] } : {}),
      },
      out,
    );
    if (i > 0)
      checkMotion(
        i,
        (chords[i - 1] as VoicedChord).voices,
        c.voices,
        readings[i - 1] as Reading,
        r,
        out,
      );
    const chord = r.chord;
    if (chord && chord.inversion === 2 && !isSeventhChord(chord.quality)) {
      const at = (j: number) => {
        const cc = chords[j];
        const rr = readings[j];
        return cc && rr
          ? { bass: cc.voices[0], chord: rr.chord, analysis: rr.analysis }
          : undefined;
      };
      if (!sixFourKind(at(i - 1), { bass: c.voices[0], chord }, at(i + 1))) {
        out.push({
          rule: 'sixFour',
          severity: RULES.sixFour.severity,
          chord: i,
          voices: ['bass'],
          message: `${r.analysis?.text ?? chord.symbol} in ${chordNo(i)} isn't one of the four six-four chords: cadential (before V, over the same bass), passing (the bass moves through it by step), pedal (the bass holds) or arpeggiated (the bass leaps within one chord).`,
        });
      }
    }
  });
  const allowed = new Set(rules);
  return out
    .filter((v) => allowed.has(v.rule))
    .sort(
      (x, y) =>
        x.chord - y.chord || (x.severity === y.severity ? 0 : x.severity === 'error' ? -1 : 1),
    );
}

/** Only the errors: an answer with none passes. */
export function voiceLeadingErrors(violations: readonly Violation[]): Violation[] {
  return violations.filter((v) => v.severity === 'error');
}
