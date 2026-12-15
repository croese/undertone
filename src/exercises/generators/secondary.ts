/**
 * Secondary chords (book ch. 17–18, M6a): secondary dominants (V/x, V7/x) and secondary leading-tone
 * chords (vii°/x, vii°7/x, viiø7/x).
 * - read:  the chord on the staff, with the key signature → its numeral ("V⁶₅/vi").
 * - write: "In B♭ major, write V7/V" → the notes on the staff.
 * - play:  the same on a keyboard (any voicing; the bass note counts).
 * - hear:  a cadence sets up the key, then the chord resolves to its target → which chord was
 *          tonicized (V7/ii, V7/IV, …). The resolution is what the ear follows.
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyCollection, keyId } from '../../engine/key';
import { CLEFS, type Clef } from '../../engine/notation';
import { formatPitchName, type Pitch, pitchToMidi, samePitchName } from '../../engine/pitch';
import {
  type RomanAnalysis,
  romanNumeral,
  SECONDARY_TYPES,
  secondaryChord,
  type SecondaryType,
  tonicizable,
  tonicizableDegrees,
} from '../../engine/roman';
import { voiceSecondaryResolution } from '../../engine/voicing';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import {
  type ChordTarget,
  checkChord,
  checkPlayedChord,
  keyCadence,
  placeChord,
  randomKey,
  romanLabel,
  romanSpoken,
} from './harmony';
import { parseWith } from './shared';

export const secondaryParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  types: z.array(z.enum(SECONDARY_TYPES)).min(1).default(['V', 'V7']),
  /** The degrees that may be tonicized (only those a key allows are used). Default: all of them. */
  targets: z.array(z.number().int().min(2).max(7)).min(1).optional(),
  maxInversion: z.number().int().min(0).max(3).default(0),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type SecondaryParams = z.infer<typeof secondaryParamsSchema>;

export interface SecondaryData {
  key: KeyContext;
  type: SecondaryType;
  /** The tonicized chord's degree. */
  target: number;
  chord: ChordId;
  analysis: RomanAnalysis;
  clef: Clef;
  voicing: Pitch[];
  /** The chord and the target it resolves to, as four voices (hear prompt and every feedback). */
  resolution: Pitch[][];
  /** Choice ids "type|target|inversion" (read) or "type|target" (hear). */
  choices: string[];
}

const READ_CHOICES = 6;

const idOf = (type: SecondaryType, target: number, inversion?: number) =>
  inversion === undefined
    ? `${type}|${String(target)}`
    : `${type}|${String(target)}|${String(inversion)}`;

function parseId(id: string): { type: SecondaryType; target: number; inversion: number } {
  const [type, target, inversion] = id.split('|');
  return { type: type as SecondaryType, target: Number(target), inversion: Number(inversion ?? 0) };
}

const isSeventh = (type: SecondaryType) => type.endsWith('7');

/** Can this type tonicize this degree? viiø7 only goes to a major chord (book 18.1). */
function fits(key: KeyContext, type: SecondaryType, target: number): boolean {
  const chord = tonicizable(key, target);
  return chord !== null && (type !== 'viiø7' || chord.quality === 'maj');
}

/**
 * The targets a question may use. Leaves out a secondary chord that is also a diatonic chord of the key
 * (in minor, V7/III is VII7 and V/VII is IV with the raised 6̂): book §17.3 says only where it goes decides
 * its name, so on its own it would be an unfair question.
 */
function targetsFor(key: KeyContext, params: SecondaryParams, type: SecondaryType): number[] {
  return fairTargets(key, type).filter((d) => (params.targets ?? [d]).includes(d));
}

/** Naming a chord tries every secondary reading, so this is cached: it depends only on key and type. */
const fairTargetCache = new Map<string, number[]>();

function fairTargets(key: KeyContext, type: SecondaryType): number[] {
  const cacheKey = `${keyId(key)}|${type}`;
  let targets = fairTargetCache.get(cacheKey);
  if (!targets) {
    targets = tonicizableDegrees(key).filter(
      (d) =>
        fits(key, type, d) &&
        romanNumeral(secondaryChord(key, d, type), key)?.applied !== undefined,
    );
    fairTargetCache.set(cacheKey, targets);
  }
  return targets;
}

/**
 * Naming tries every reading of the chord, and a question names each of its choices (when it's built, shown
 * and checked), so the names are cached: they depend only on key, type, target and inversion.
 */
const analysisCache = new Map<string, RomanAnalysis>();

function analyse(key: KeyContext, type: SecondaryType, target: number, inversion: number) {
  const cacheKey = `${keyId(key)}|${idOf(type, target, inversion)}`;
  let a = analysisCache.get(cacheKey);
  if (!a) {
    const named = romanNumeral(secondaryChord(key, target, type, inversion), key);
    if (!named) throw new Error(`No numeral for ${type}/${String(target)} in ${formatKey(key)}`);
    a = named;
    analysisCache.set(cacheKey, a);
  }
  return a;
}

/**
 * The answer and the wrong numerals most worth telling apart: the same type of other targets, the same
 * target with another type, and other inversions of the chord.
 */
function readChoices(rng: Rng, params: SecondaryParams, d: Omit<SecondaryData, 'choices'>) {
  const answer = idOf(d.type, d.target, d.chord.inversion);
  const maxInv = Math.min(params.maxInversion, isSeventh(d.type) ? 3 : 2);
  const pool: { id: string; rank: number }[] = [];
  for (const type of params.types) {
    for (const target of targetsFor(d.key, params, type)) {
      for (let inv = 0; inv <= Math.min(maxInv, isSeventh(type) ? 3 : 2); inv++) {
        const id = idOf(type, target, inv);
        if (id === answer) continue;
        const sameChord = type === d.type && target === d.target;
        const near = (type === d.type || target === d.target) && inv === d.chord.inversion;
        pool.push({ id, rank: sameChord ? 0 : near ? 1 : 2 });
      }
    }
  }
  const others = shuffle(rng, pool)
    .sort((a, b) => a.rank - b.rank)
    .map((p) => p.id);
  return [answer, ...others.slice(0, READ_CHOICES - 1)].sort((a, b) => {
    const x = parseId(a);
    const y = parseId(b);
    return (
      x.target - y.target ||
      SECONDARY_TYPES.indexOf(x.type) - SECONDARY_TYPES.indexOf(y.type) ||
      x.inversion - y.inversion
    );
  });
}

function generate(rng: Rng, params: SecondaryParams, mode: Mode): Question<SecondaryData> {
  let key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  let type = pick(rng, params.types);
  // A minor key may have no target for viiø7 among those allowed: pick again.
  for (let tries = 0; targetsFor(key, params, type).length === 0; tries++) {
    if (tries > 50) throw new Error('No secondary chord fits these settings');
    key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
    type = pick(rng, params.types);
  }
  const target = pick(rng, targetsFor(key, params, type));
  const maxInv = mode === 'hear' ? 0 : Math.min(params.maxInversion, isSeventh(type) ? 3 : 2);
  const inversion = randomInt(rng, maxInv + 1);
  const chord = secondaryChord(key, target, type, inversion);
  const analysis = analyse(key, type, target, inversion);
  const clef = pick(rng, params.clefs);
  const resolution = voiceSecondaryResolution(key, target, chord);
  const voicing = mode === 'hear' ? (resolution[0] ?? []) : placeChord(chord, clef);
  const base = { key, type, target, chord, analysis, clef, voicing, resolution };
  // By ear, every chord this type could tonicize is a choice, even in a tier that asks about one.
  const choices =
    mode === 'hear'
      ? targetsFor(key, { ...params, targets: undefined }, type).map((t) => idOf(type, t))
      : readChoices(rng, params, base);
  const data: SecondaryData = { ...base, choices };
  return {
    id: `${keyId(key)}-${analysis.text}-${clef}-${mode}`,
    generator: secondaryGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: SecondaryData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }],
  };
}

function promptFor(d: SecondaryData, mode: Mode): Question['prompt'] {
  const key = formatKey(d.key);
  const label = romanLabel(d.analysis);
  switch (mode) {
    case 'read':
      return { text: `In ${key}, which Roman numeral is this chord?`, staff: shown(d) };
    case 'hear':
      return {
        text: `The cadence sets up the key. Then a ${d.type.startsWith('V') ? 'secondary dominant' : 'secondary leading-tone chord'} resolves: which chord does it tonicize?`,
        context: keyCadence(d.key),
        audio: d.resolution.map((c) => c.map(pitchToMidi)),
      };
    case 'write':
      return { text: `In ${key}, write ${label} (${d.clef} clef).` };
    case 'play':
      return { text: `In ${key}, play ${label}.` };
  }
}

function inputFor(d: SecondaryData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
    case 'hear':
      return {
        kind: 'choice',
        options: d.choices.map((id) => {
          const c = parseId(id);
          const a = analyse(d.key, c.type, c.target, c.inversion);
          return { id, label: romanLabel(a), longLabel: romanSpoken(a) };
        }),
      };
    case 'write':
      return {
        kind: 'staff',
        clef: d.clef,
        keySignature: d.key,
        given: [],
        maxColumns: 1,
        maxNotesPerColumn: d.chord.tones.length + 1,
      };
    case 'play':
      return { kind: 'notes', count: d.chord.tones.length };
  }
}

/** The target as written after the slash, and its chord: "V (F major)". */
function targetText(d: Pick<SecondaryData, 'key' | 'target'>): string {
  const chord = tonicizable(d.key, d.target) as ChordId;
  const name = `${formatPitchName(chord.root)} ${chord.quality === 'maj' ? 'major' : 'minor'}`;
  const a = romanNumeral(chord, d.key);
  return `${a?.numeral ?? ''} (${name})`;
}

/**
 * How the numeral becomes notes (book 17.5, 18.4): find the target, then the chord a 5th above it (V) or
 * a half step below it (vii), and the notes the key doesn't have.
 */
function spellOut(d: SecondaryData): string {
  const target = tonicizable(d.key, d.target) as ChordId;
  const tones = d.chord.tones.map(formatPitchName).join(' ');
  const how = d.type.startsWith('V')
    ? `the ${d.type} of ${targetText(d)}: its root ${formatPitchName(d.chord.root)} is a 5th above ${formatPitchName(target.root)}`
    : `the ${d.type} of ${targetText(d)}: its root ${formatPitchName(d.chord.root)} is the leading tone of ${formatPitchName(target.root)}, a half step below it`;
  const chromatic = d.chord.tones.filter(
    (t) => !keyCollection(d.key).some((n) => samePitchName(n, t)),
  );
  const outside =
    chromatic.length > 0
      ? ` ${chromatic.map(formatPitchName).join(' and ')} ${chromatic.length === 1 ? "isn't" : "aren't"} in ${formatKey(d.key)}: the sign of a secondary chord.`
      : '';
  const bass =
    d.chord.inversion > 0 ? ` The figures put ${formatPitchName(d.chord.bass)} in the bass.` : '';
  return `${romanLabel(d.analysis)} is ${how}. Its notes are ${tones}.${outside}${bass}`;
}

function result(d: SecondaryData, correct: boolean, message: string, mode: Mode, given?: string) {
  const r: CheckResult = {
    correct,
    feedback: {
      message,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: d.resolution.map((c) => c.map(pitchToMidi)),
      ...(mode === 'hear' ? { context: keyCadence(d.key) } : {}),
    },
  };
  if (!correct && given) {
    r.confusion = { topic: 'secondary', expected: d.analysis.text, given };
  }
  return r;
}

function checkChoice(d: SecondaryData, id: string, mode: Mode): CheckResult {
  const want = romanLabel(d.analysis);
  const answerId =
    mode === 'hear' ? idOf(d.type, d.target) : idOf(d.type, d.target, d.chord.inversion);
  if (id === answerId) return result(d, true, `Yes: ${want}. ${spellOut(d)}`, mode);
  const c = parseId(id);
  const guess = analyse(d.key, c.type, c.target, mode === 'hear' ? 0 : c.inversion);
  if (mode === 'hear') {
    return result(
      d,
      false,
      `It tonicized ${targetText(d)}, not ${targetText({ key: d.key, target: c.target })}: listen to where the chord goes, it lands on its target as if that were the tonic. ${spellOut(d)}`,
      mode,
      guess.text,
    );
  }
  const why =
    c.type === d.type && c.target === d.target
      ? `Right chord, wrong inversion: ${formatPitchName(d.chord.bass)} is in the bass.`
      : c.target === d.target
        ? `Right target, but stack the notes in thirds: the root is ${formatPitchName(d.chord.root)} and the chord is ${d.chord.symbol}.`
        : `Stack the notes in thirds to find the root, ${formatPitchName(d.chord.root)}, then ask which chord of the key it's the ${d.type.startsWith('V') ? 'dominant' : 'leading tone'} of.`;
  return result(
    d,
    false,
    `It's ${want}, not ${romanLabel(guess)}. ${why} ${spellOut(d)}`,
    mode,
    guess.text,
  );
}

function target(d: SecondaryData): ChordTarget {
  return {
    chord: d.chord,
    voicing: d.voicing,
    clef: d.clef,
    key: d.key,
    name: `${romanLabel(d.analysis)} in ${formatKey(d.key)}`,
    hint: spellOut(d),
  };
}

function check(q: Question<SecondaryData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id, q.mode);
    case 'staff':
      return checkChord(target(q.data), answer.columns.flat(), true);
    case 'notes':
      return checkPlayedChord(target(q.data), answer.midis);
    default:
      throw new Error(`Secondary chord questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<SecondaryData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: [d.voicing] };
    case 'notes':
      return { kind: 'notes', midis: d.voicing.map(pitchToMidi) };
    default:
      return {
        kind: 'choice',
        id: q.mode === 'hear' ? idOf(d.type, d.target) : idOf(d.type, d.target, d.chord.inversion),
      };
  }
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** The degree after the slash in "V7/ii" → 2. */
function targetOfText(text: string): number | undefined {
  const numeral = /\/([IViv]+)$/.exec(text)?.[1];
  return numeral ? NUMERALS.indexOf(numeral.toUpperCase()) + 1 : undefined;
}

/** The type of "V6/5/ii" → V7, "vii°4/3/V" → vii°7, "V/vi" → V. */
function typeOfText(text: string): SecondaryType | undefined {
  const m = /^(V|vii)([°ø]?)(7|6\/5|4\/3|4\/2|6|6\/4)?\//.exec(text);
  if (!m) return undefined;
  const seventh = ['7', '6/5', '4/3', '4/2'].includes(m[3] ?? '');
  const type = `${m[1] ?? ''}${m[2] ?? ''}${seventh ? '7' : ''}`;
  return (SECONDARY_TYPES as readonly string[]).includes(type)
    ? (type as SecondaryType)
    : undefined;
}

export const secondaryGenerator: Generator<SecondaryParams, SecondaryData> = {
  id: 'secondary',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(secondaryParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'secondary') return null;
    const want = targetOfText(c.expected);
    const got = targetOfText(c.given);
    const wantType = typeOfText(c.expected);
    const gotType = typeOfText(c.given);
    if (want === undefined || got === undefined || !wantType || !gotType) return null;
    // Two targets mixed up: that type, those targets. One target, two types: that target, those types.
    return want === got
      ? { ...params, targets: [want], types: [...new Set([wantType, gotType])] }
      : { ...params, targets: [want, got], types: [wantType] };
  },
  generate,
  check,
  solve,
};
