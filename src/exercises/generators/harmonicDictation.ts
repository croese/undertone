/**
 * Harmonic dictation (PLAN §7.8; M10, DECISIONS.md "M10 decisions"): a cadence sets the key, a progression of four
 * to six chords plays in four parts, and you write its bass line and Roman numerals. The first chord is given.
 * - Progressions are walks through `NEXT`, the usual successors of each chord (the book's flowchart, §9.4, with
 *   the inversions a bass line uses), from I to a cadence: authentic or plagal, half, or deceptive.
 * - Right only when every bass note (in any octave) and every numeral is. The feedback takes each wrong chord in
 *   turn and says which half was wrong, and why two chords over the same bass differ.
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { degreeOfLetter, formatKey, type KeyContext, keyId } from '../../engine/key';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  pitchClass,
  type PitchName,
  pitchToMidi,
  samePitchName,
} from '../../engine/pitch';
import { parseProgression, type ProgressionChord, voiceAnalysed } from '../../engine/progression';
import { checkVoiceLeading, type FourVoices, voiceLeadingErrors } from '../../engine/voiceLeading';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Confusion,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import { keyCadence, randomKey, romanLabel, romanSpoken } from './harmony';
import { parseWith } from './shared';

/** The chords a level can use, written as in major, in the order their buttons go. */
export const DICTATION_CHORDS = [
  'I',
  'I6',
  'ii',
  'ii6',
  'IV',
  'IV6',
  'V',
  'V6',
  'V7',
  'vi',
] as const;
export type DictationChord = (typeof DICTATION_CHORDS)[number];

/** The same chords in minor. Its ii° is used only in first inversion, as usual. */
const MINOR: Record<DictationChord, string | null> = {
  I: 'i',
  I6: 'i6',
  ii: null,
  ii6: 'ii°6',
  IV: 'iv',
  IV6: 'iv6',
  V: 'V',
  V6: 'V6',
  V7: 'V7',
  vi: 'VI',
};

/**
 * What each chord usually goes to. Left out on purpose: a chord and its seventh or another chord over a held bass
 * (V–V⁷, vi–IV⁶: hard to hear as two chords), a bass leaping by tritone (IV–V⁶) or, in minor, by an augmented
 * interval (i⁶–V⁶, iv⁶–V⁶), and V⁷–I⁶ (its 7th falls to the note in the bass).
 */
export const NEXT: Record<DictationChord, readonly DictationChord[]> = {
  I: ['I6', 'ii', 'ii6', 'IV', 'IV6', 'V', 'V6', 'V7', 'vi'],
  I6: ['I', 'ii', 'ii6', 'IV', 'V', 'V7'],
  ii: ['V', 'V6', 'V7'],
  ii6: ['V', 'V7'],
  IV: ['I', 'I6', 'ii', 'V', 'V7'],
  IV6: ['V', 'V7'],
  V: ['I', 'I6', 'vi'],
  V6: ['I'],
  V7: ['I', 'vi'],
  vi: ['ii', 'ii6', 'IV'],
};

const CADENCES = {
  authentic: { major: 'an authentic cadence (V–I)', minor: 'an authentic cadence (V–i)' },
  plagal: { major: 'a plagal cadence (IV–I)', minor: 'a plagal cadence (iv–i)' },
  half: { major: 'a half cadence, stopping on V', minor: 'a half cadence, stopping on V' },
  deceptive: {
    major: 'a deceptive cadence (V goes to vi, not I)',
    minor: 'a deceptive cadence (V goes to VI, not i)',
  },
} as const;
type CadenceKind = keyof typeof CADENCES;

/** The cadence two last chords make, or null when a progression can't stop there. */
export function cadenceOf(from: DictationChord, to: DictationChord): CadenceKind | null {
  if (to === 'I')
    return from === 'V' || from === 'V7' ? 'authentic' : from === 'IV' ? 'plagal' : null;
  if (to === 'V') return 'half';
  if (to === 'vi') return from === 'V' || from === 'V7' ? 'deceptive' : null;
  return null;
}

/**
 * Every progression of `length` chords from `pool`, from I to a cadence: three different chords or more, none more
 * than twice (I three times, coming home at the end), and at least one of `features` (what the level is about).
 */
export function dictationProgressions(
  pool: readonly DictationChord[],
  length: number,
  features: readonly DictationChord[] = [],
): DictationChord[][] {
  const out: DictationChord[][] = [];
  const walk = (path: DictationChord[]) => {
    const last = path[path.length - 1] as DictationChord;
    if (path.length === length) {
      if (!cadenceOf(path[length - 2] as DictationChord, last)) return;
      if (new Set(path).size < 3) return;
      if (features.length > 0 && !features.some((f) => path.includes(f))) return;
      out.push(path);
      return;
    }
    for (const next of NEXT[last]) {
      if (!pool.includes(next)) continue;
      if (path.filter((c) => c === next).length === (next === 'I' ? 3 : 2)) continue;
      walk([...path, next]);
    }
  };
  walk(['I']);
  return out;
}

const chordSchema = z.enum(DICTATION_CHORDS);

export const harmonicDictationParamsSchema = z
  .strictObject({
    keyModes: z
      .array(z.enum(['major', 'minor']))
      .min(1)
      .default(['major']),
    maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
    /** Written as in major; a minor key uses the same chords of its own. */
    chords: z.array(chordSchema).min(3).default(['I', 'IV', 'V']),
    /** Every progression has at least one of these: what the level adds. */
    features: z.array(chordSchema).default([]),
    length: z.tuple([z.number().int().min(3), z.number().int().max(6)]).default([4, 5]),
  })
  .refine((p) => p.length[0] <= p.length[1], { error: 'length: the shortest comes first' });

export type HarmonicDictationParams = z.infer<typeof harmonicDictationParamsSchema>;

export interface HarmonicDictationData {
  key: KeyContext;
  /** The numerals, as the progression parser reads them in the key: "ii°6". */
  numerals: string[];
  /** Four voices a chord, bass first. */
  voicings: Pitch[][];
  cadence: CadenceKind;
}

const inMode = (c: DictationChord, key: KeyContext) => (key.mode === 'minor' ? MINOR[c] : c);

function read(numerals: readonly string[], key: KeyContext): ProgressionChord[] {
  const parsed = parseProgression(numerals.join(' '), key);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.chords;
}

const chordOf = (numeral: string, key: KeyContext) => read([numeral], key)[0] as ProgressionChord;
const labelOf = (numeral: string, key: KeyContext) => romanLabel(chordOf(numeral, key).analysis);

/** Walks by pool, length and features: the same few lists for every question. */
const WALKS = new Map<string, DictationChord[][]>();

function walks(params: HarmonicDictationParams, mode: KeyContext['mode'], length: number) {
  const usable = (c: DictationChord) => mode === 'major' || MINOR[c] !== null;
  const pool = params.chords.filter(usable);
  const id = [mode, length, pool.join(), params.features.join()].join('|');
  let found = WALKS.get(id);
  if (!found) {
    found = dictationProgressions(pool, length, params.features);
    WALKS.set(id, found);
  }
  return found;
}

const SMOOTH = { smoothBass: true };

/**
 * In four parts, the melody ending on any note of the last chord, so that the top voice doesn't give the cadence away.
 * An ending that would break a part-writing rule (a tenor too low, in a few keys) is passed over. The bass goes by step
 * where it can, never by a 7th: it's the line to write down.
 */
function voice(rng: Rng, chords: readonly ProgressionChord[], key: KeyContext): Pitch[][] {
  const { tones } = (chords[chords.length - 1] as ProgressionChord).chord;
  const voicings = shuffle(rng, tones).map((top) => voiceAnalysed(chords, top, SMOOTH));
  const clean = voicings.find((columns) => {
    const voiced = chords.map(({ chord, analysis }, i) => ({
      voices: columns[i] as unknown as FourVoices,
      chord,
      analysis,
    }));
    return voiceLeadingErrors(checkVoiceLeading(voiced, key)).length === 0;
  });
  return clean ?? voiceAnalysed(chords, undefined, SMOOTH);
}

function generate(
  rng: Rng,
  params: HarmonicDictationParams,
  mode: Mode,
): Question<HarmonicDictationData> {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const length = params.length[0] + randomInt(rng, params.length[1] - params.length[0] + 1);
  const all = walks(params, key.mode, length);
  // Two in three end on the tonic; the rest stop on V, or on vi when the level has it.
  const home = all.filter((p) => p[p.length - 1] === 'I');
  const away = all.filter((p) => p[p.length - 1] !== 'I');
  const wantHome = randomInt(rng, 3) < 2;
  const from = wantHome ? home : away;
  const path = pick(rng, from.length > 0 ? from : all);
  const numerals = path.map((c) => inMode(c, key) as string);
  const chords = read(numerals, key);
  const voicings = voice(rng, chords, key);
  const cadence = cadenceOf(
    path[path.length - 2] as DictationChord,
    path[path.length - 1] as DictationChord,
  ) as CadenceKind;
  const options = params.chords.flatMap((c) => inMode(c, key) ?? []);
  const top = (voicings[voicings.length - 1] as Pitch[])[3] as Pitch;
  return {
    id: `${keyId(key)}-${numerals.join('_')}-${formatPitch(top)}`,
    generator: harmonicDictationGenerator.id,
    mode,
    prompt: {
      text: `After the cadence, write the bass line and the Roman numerals: ${String(length)} chords in ${formatKey(key)}. The first is given.`,
      context: keyCadence(key),
      audio: voicings.map((v) => v.map(pitchToMidi)),
    },
    input: {
      kind: 'bassNumerals',
      keySignature: key,
      length,
      given: { bass: voicings[0]?.[0] as Pitch, numeral: numerals[0] as string },
      options: options.map((id) => {
        const { analysis } = chordOf(id, key);
        return { id, label: romanLabel(analysis), longLabel: romanSpoken(analysis) };
      }),
    },
    data: { key, numerals, voicings, cadence },
  };
}

// --- Checking -----------------------------------------------------------------------------------------

const caret = (key: KeyContext, note: PitchName) => `${String(degreeOfLetter(key, note.letter))}̂`;
/** "F (4̂)" */
const named = (key: KeyContext, note: PitchName) =>
  `${formatPitchName(note)} (${caret(key, note)})`;

/** What's different above the bass when two chords share it: IV and ii⁶ on 4̂, V and V⁷, vi and IV⁶. */
function aboveTheBass(want: ChordId, given: ChordId, names: [string, string], key: KeyContext) {
  const only = (a: ChordId, b: ChordId) =>
    a.tones.filter((t) => !b.tones.some((u) => samePitchName(t, u))).map((t) => caret(key, t));
  const extra = only(want, given).join(' and ');
  const missing = only(given, want).join(' and ');
  const [w, g] = names;
  const base = `both have ${caret(key, want.bass)} in the bass`;
  if (!missing) return `${base}, but ${w} has ${extra} above it as well`;
  if (!extra) return `${base}, but ${g} would have ${missing} above it as well`;
  return `${base}, but ${w} has ${extra} above it where ${g} has ${missing}`;
}

/** Everything wrong with one chord, in a sentence, or null when it's right. */
function chordProblem(
  d: HarmonicDictationData,
  i: number,
  bass: Pitch | undefined,
  numeral: string | null,
): string | null {
  const { key } = d;
  const wantBass = d.voicings[i]?.[0] as Pitch;
  const want = d.numerals[i] as string;
  const bassRight = !!bass && samePitchName(bass, wantBass);
  const numeralRight = numeral === want;
  if (bassRight && numeralRight) return null;
  const w = labelOf(want, key);
  const which = `Chord ${String(i + 1)}:`;
  const respelled =
    bass && !bassRight && pitchClass(bass) === pitchClass(wantBass)
      ? `${formatPitchName(bass)} sounds right, but in ${formatKey(key)} it's written ${formatPitchName(wantBass)}`
      : null;
  const sameDegree = bass && bass.letter === wantBass.letter;
  if (numeralRight) {
    if (respelled) return `${which} ${w} is right, and ${respelled}.`;
    const problem = sameDegree
      ? `the bass is ${formatPitchName(wantBass)}, not ${formatPitchName(bass)}: check the accidental${key.mode === 'minor' && caret(key, wantBass).startsWith('7') ? ', as V takes the raised 7̂' : ''}`
      : bass
        ? `the bass is ${named(key, wantBass)}, not ${named(key, bass)}`
        : `it has no bass note; it's ${named(key, wantBass)}`;
    return `${which} ${w} is right, but ${problem}.`;
  }
  if (numeral === null) {
    const b = bassRight
      ? `${named(key, wantBass)} is right`
      : `the bass is ${named(key, wantBass)}`;
    return `${which} ${b}; it had no numeral, and it's ${w}.`;
  }
  const g = labelOf(numeral, key);
  if (!bassRight) {
    return `${which} it was ${w} over ${named(key, wantBass)}; you wrote ${g}${bass ? ` over ${named(key, bass)}` : ' and no bass note'}.`;
  }
  const wantChord = chordOf(want, key).chord;
  const givenChord = chordOf(numeral, key).chord;
  const why = samePitchName(wantChord.bass, givenChord.bass)
    ? aboveTheBass(wantChord, givenChord, [w, g], key)
    : `${g} has ${named(key, givenChord.bass)} in the bass`;
  return `${which} the bass, ${named(key, wantBass)}, is right, but it's ${w}, not ${g}: ${why}.`;
}

/** The first wrong chord's confusion: its numeral, or else its bass note as a scale degree. */
function confusionOf(
  d: HarmonicDictationData,
  bass: readonly Pitch[],
  numerals: readonly (string | null)[],
): Confusion | undefined {
  for (const [i, want] of d.numerals.entries()) {
    const numeral = numerals[i];
    if (numeral && numeral !== want) {
      return {
        topic: 'harmonicDictation',
        expected: labelOf(want, d.key),
        given: labelOf(numeral, d.key),
      };
    }
    const wantBass = d.voicings[i]?.[0] as Pitch;
    const given = bass[i];
    if (given && given.letter !== wantBass.letter) {
      return {
        topic: 'bassLine',
        expected: caret(d.key, wantBass),
        given: caret(d.key, given),
      };
    }
  }
  return undefined;
}

function check(q: Question<HarmonicDictationData>, answer: Answer): CheckResult {
  if (answer.kind !== 'bassNumerals')
    throw new Error(`Harmonic dictation doesn't take ${answer.kind}`);
  const d = q.data;
  const labels = d.numerals.map((n) => labelOf(n, d.key));
  const basses = d.voicings.map((v) => v[0] as Pitch);
  const problems = d.numerals.flatMap(
    (_, i) => chordProblem(d, i, answer.bass[i], answer.numerals[i] ?? null) ?? [],
  );
  const correct = problems.length === 0;
  const whole = `${labels.join(' – ')}, over ${basses.map((b) => caret(d.key, b)).join(' ')} in the bass, ending with ${CADENCES[d.cadence][d.key.mode]}`;
  const given: Notation = {
    clef: 'bass',
    keySignature: d.key,
    columns: d.numerals.map((_, i) => {
      const pitch = answer.bass[i];
      if (!pitch) return { notes: [] };
      const right = samePitchName(pitch, basses[i] as Pitch);
      return { notes: [{ pitch, mark: right ? ('correct' as const) : ('wrong' as const) }] };
    }),
    labels: d.numerals.map((want, i) => {
      const n = answer.numerals[i];
      return n ? `${labelOf(n, d.key)}${n === want ? '' : ' ✗'}` : '? ✗';
    }),
  };
  const confusion = confusionOf(d, answer.bass, answer.numerals);
  return {
    correct,
    feedback: {
      message: correct ? `Yes: ${whole}.` : `${problems.join(' ')} The progression: ${whole}.`,
      answer: {
        clef: 'grand',
        keySignature: d.key,
        columns: d.voicings.map((v) => ({
          notes: v.map((pitch, voice) => ({
            pitch,
            ...(voice === 0
              ? { mark: correct ? ('correct' as const) : ('expected' as const) }
              : {}),
          })),
        })),
        labels,
      },
      ...(correct ? {} : { given }),
      audio: d.voicings.map((v) => v.map(pitchToMidi)),
      context: keyCadence(d.key),
    },
    ...(confusion ? { confusion } : {}),
  };
}

function solve(q: Question<HarmonicDictationData>): Answer {
  return {
    kind: 'bassNumerals',
    bass: q.data.voicings.map((v) => v[0] as Pitch),
    numerals: [...q.data.numerals],
  };
}

export const harmonicDictationGenerator: Generator<HarmonicDictationParams, HarmonicDictationData> =
  {
    id: 'harmonicDictation',
    modes: ['hear'],
    parse: (params) => {
      const p = parseWith(harmonicDictationParamsSchema, params);
      for (const mode of p.keyModes)
        for (let n = p.length[0]; n <= p.length[1]; n++)
          if (walks(p, mode, n).length === 0)
            throw new Error(`No ${mode} progression of ${String(n)} chords fits these settings`);
      return p;
    },
    generate,
    check,
    solve,
    placement: false,
  };
