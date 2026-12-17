/**
 * Non-chord tones in four parts (book ch. 28, M7b; DECISIONS.md "M7b decisions"). A progression the app has
 * voiced (it passes the checker), and the voice-leading checker as the judge:
 * - write: embellish it. Every note is given; select one and pick a non-chord tone from the menu of those that
 *          fit ("pick and place", `nctOptions`). Right with at least `count` NCTs (and the `kinds` asked for)
 *          and no voice-leading errors: an NCT can make parallels or clash with another (§28.2–28.3).
 * - read:  find the error: the passage with a few NCTs, one of which breaks a rule (parallel 5ths or octaves,
 *          a clash, or a note that isn't a non-chord tone at all) → which?
 */
import { z } from 'zod';
import {
  choraleSound,
  type Embellishment,
  NCT_NAMES,
  type NctKind,
  nctOptions,
} from '../../engine/embellishment';
import {
  formatKey,
  type KeyContext,
  keyId,
  signatureAccidental,
  signatureCount,
} from '../../engine/key';
import {
  formatPitch,
  letterAt,
  type Pitch,
  pitchClass,
  pitchToMidi,
  staffStep,
} from '../../engine/pitch';
import { type ProgressionChord, voiceAnalysed } from '../../engine/progression';
import {
  ALL_RULES,
  checkVoiceLeading,
  type FourVoices,
  nctKinds,
  RULES,
  VOICE_NAMES,
  type Violation,
  voiceLeadingErrors,
} from '../../engine/voiceLeading';
import { pick, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type NotatedColumn,
  type Notation,
  type NotationMark,
  type Question,
  type TimedSound,
} from '../framework/types';
import { randomKey, romanLabel } from './harmony';
import { parseWith } from './shared';
import { chordsOf, modeOf } from './voiceLeading';

const KINDS = [
  'passing',
  'chromaticPassing',
  'neighbor',
  'anticipation',
  'escape',
  'suspension',
  'retardation',
  'appoggiatura',
] as const satisfies readonly NctKind[];

/** The errors "find the error" plants: the ones NCTs make (§28.2–28.3). */
export const NCT_ERRORS = [
  'parallelFifths',
  'parallelOctaves',
  'nctClash',
  'nonChordTone',
] as const;
type NctError = (typeof NCT_ERRORS)[number];

export const DEFAULT_EMBELLISH_PROGRESSIONS = [
  'I IV V I',
  'I vi IV V I',
  'I ii6 V I',
  'I IV I6 V I',
];

export const embellishParamsSchema = z.strictObject({
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  progressions: z.array(z.string()).min(1).default(DEFAULT_EMBELLISH_PROGRESSIONS),
  /** Write: how many non-chord tones to add. */
  count: z.number().int().min(1).max(6).default(2),
  /** Write: kinds that must be among them. */
  kinds: z.array(z.enum(KINDS)).default([]),
  /** Read: the errors a question may plant. */
  errors: z
    .array(z.enum(NCT_ERRORS))
    .min(1)
    .default([...NCT_ERRORS]),
});

export type EmbellishParams = z.infer<typeof embellishParamsSchema>;

type Ncts = (Embellishment | null)[][];

export interface EmbellishData {
  key: KeyContext;
  text: string;
  /** The chord tones, bass first. */
  voicing: Pitch[][];
  count: number;
  kinds: NctKind[];
  /** A good embellishment: write's model answer, read's correct version. */
  solution: Ncts;
  /** Read: the solution with one bad NCT added, and where. */
  faulty?: { ncts: Ncts; error: NctError; column: number; voice: number };
  choices?: NctError[];
}

const noNcts = (voicing: readonly unknown[]): Ncts => voicing.map(() => [null, null, null, null]);
const copyNcts = (n: Ncts): Ncts => n.map((r) => r.map((e) => (e ? { ...e } : null)));

function check(
  voicing: readonly (readonly Pitch[])[],
  ncts: Ncts,
  chords: readonly ProgressionChord[],
  key: KeyContext,
): Violation[] {
  return checkVoiceLeading(
    voicing.map((v, i) => {
      const c = chords[i] as ProgressionChord;
      return {
        voices: v as unknown as FourVoices,
        chord: c.chord,
        analysis: c.analysis,
        ncts: ncts[i] ?? [],
      };
    }),
    key,
    ALL_RULES,
  );
}

/** Every NCT the menu would offer anywhere in the passage, given the NCTs already there. */
function allOptions(
  voicing: readonly (readonly Pitch[])[],
  ncts: Ncts,
  chords: readonly ProgressionChord[],
  key: KeyContext,
): { column: number; voice: number; kind: NctKind; e: Embellishment }[] {
  const out: { column: number; voice: number; kind: NctKind; e: Embellishment }[] = [];
  voicing.forEach((v, i) => {
    for (let k = 0; k < 4; k++) {
      if (ncts[i]?.[k]) continue;
      const prevNct = ncts[i - 1]?.[k];
      const nextNct = ncts[i + 1]?.[k];
      const before = voicing[i - 1]?.[k];
      const after = voicing[i + 1]?.[k];
      for (const o of nctOptions(
        {
          here: v[k] as Pitch,
          chordTones: (chords[i] as ProgressionChord).chord.tones,
          ...(before && !(prevNct && !prevNct.onBeat) ? { before } : {}),
          ...(after && !nextNct?.onBeat ? { after } : {}),
        },
        key,
      )) {
        out.push({ column: i, voice: k, kind: o.kind, e: o.embellishment });
      }
    }
  });
  return out;
}

/**
 * The rules an NCT added at chord `i` breaks, when the passage had no errors without it: it can only break
 * rules at chord i and the motions into and out of it, so the checker reads chords i-1 to i+2 (each NCT keeps
 * its neighbours) and only the findings at i and i+1 count.
 */
function newErrors(
  voicing: readonly (readonly Pitch[])[],
  ncts: Ncts,
  chords: readonly ProgressionChord[],
  key: KeyContext,
  i: number,
): Set<string> {
  const [start, end] = [Math.max(0, i - 1), Math.min(voicing.length, i + 3)];
  const at = i - start;
  return new Set(
    voiceLeadingErrors(
      check(voicing.slice(start, end), ncts.slice(start, end), chords.slice(start, end), key),
    )
      .filter((x) => x.chord === at || x.chord === at + 1)
      .map((x) => x.rule),
  );
}

const withNct = (ncts: Ncts, column: number, voice: number, e: Embellishment): Ncts => {
  const out = copyNcts(ncts);
  (out[column] as (Embellishment | null)[])[voice] = { ...e };
  return out;
};

/**
 * A good embellishment: NCTs added one at a time, the kinds asked for first, each kept only if the passage still
 * has no errors. Null when it can't reach `count` with every kind.
 */
function embellish(
  rng: Rng,
  voicing: Pitch[][],
  chords: readonly ProgressionChord[],
  key: KeyContext,
  count: number,
  kinds: readonly NctKind[],
): Ncts | null {
  let ncts = noNcts(voicing);
  const placed: NctKind[] = [];
  const wanted = [...kinds];
  for (let tries = 0; tries < 40 && (placed.length < count || wanted.length > 0); tries++) {
    const options = shuffle(rng, allOptions(voicing, ncts, chords, key));
    const next = wanted[0];
    const ordered = next ? options.filter((o) => o.kind === next) : options;
    const good = ordered.find(
      (o) =>
        newErrors(voicing, withNct(ncts, o.column, o.voice, o.e), chords, key, o.column).size === 0,
    );
    if (!good) return null;
    ncts = withNct(ncts, good.column, good.voice, good.e);
    placed.push(good.kind);
    if (next) wanted.shift();
  }
  return placed.length >= count && wanted.length === 0 ? ncts : null;
}

/** Notes `steps` letters from a chord tone (1: a step, 2: a 3rd), up and down, as the key spells them. */
function nearNotes(p: Pitch, key: KeyContext, steps: readonly number[] = [1]): Pitch[] {
  return steps
    .flatMap((n) => [n, -n])
    .map((d) => {
      const step = staffStep(p) + d;
      const letter = letterAt(step);
      return {
        letter,
        accidental: signatureAccidental(signatureCount(key), letter),
        octave: Math.floor(step / 7),
      };
    });
}

/**
 * One bad NCT added to a good embellishment that breaks exactly one of `wanted`, or null. Planted mid-passage
 * (review of M7b): an NCT on the first beat or after the last chord has no note on one side, so it could be
 * nothing else, and the question would give itself away. So an on-beat NCT never goes in the first chord or an
 * after-beat one in the last, and the first and last chords are used only when nothing in between breaks the
 * rule. Besides notes a step away, a note a 3rd from the chord tone (not itself a chord tone) is tried: one
 * approached and left by leap, or left by leap the wrong way, is no kind of NCT.
 */
function plant(
  rng: Rng,
  voicing: Pitch[][],
  good: Ncts,
  chords: readonly ProgressionChord[],
  key: KeyContext,
  wanted: readonly NctError[],
): NonNullable<EmbellishData['faulty']> | null {
  const byError = new Map<NctError, { ncts: Ncts; column: number; voice: number }[]>();
  const last = voicing.length - 1;
  voicing.forEach((v, i) => {
    const tones = (chords[i] as ProgressionChord).chord.tones.map(pitchClass);
    for (let k = 0; k < 4; k++) {
      if (good[i]?.[k]) continue;
      for (const onBeat of [false, true]) {
        // Something on both sides of it.
        if (onBeat ? i === 0 : i === last) continue;
        // Don't sit next to another NCT in the same voice: the shapes would run together.
        if (onBeat ? good[i - 1]?.[k] : good[i + 1]?.[k]) continue;
        const pitches = nearNotes(v[k] as Pitch, key, [1, 2]).filter(
          (p) => !tones.includes(pitchClass(p)),
        );
        for (const pitch of pitches) {
          const ncts = withNct(good, i, k, { pitch, onBeat });
          const errors = newErrors(voicing, ncts, chords, key, i);
          const [only] = [...errors];
          if (errors.size !== 1 || !only || !(wanted as readonly string[]).includes(only)) continue;
          const error = only as NctError;
          byError.set(error, [...(byError.get(error) ?? []), { ncts, column: i, voice: k }]);
        }
      }
    }
  });
  const kinds = [...byError.keys()].sort();
  if (kinds.length === 0) return null;
  const error = pick(rng, kinds);
  const all = byError.get(error) ?? [];
  const inner = all.filter((c) => c.column > 0 && c.column < last);
  return { ...pick(rng, inner.length > 0 ? inner : all), error };
}

function generate(rng: Rng, params: EmbellishParams, mode: Mode): Question<EmbellishData> {
  for (let tries = 0; tries < 60; tries++) {
    const text = pick(rng, params.progressions);
    const key = randomKey(rng, [modeOf(text)], params.maxKeyAccidentals);
    const chords = chordsOf(text, key);
    const voicing = voiceAnalysed(chords);
    if (voiceLeadingErrors(check(voicing, noNcts(voicing), chords, key)).length > 0) continue;
    const count = mode === 'read' ? 2 : params.count;
    const kinds = mode === 'read' ? [] : params.kinds;
    const solution = embellish(rng, voicing, chords, key, count, kinds);
    if (!solution) continue;
    const base: EmbellishData = { key, text, voicing, count, kinds: [...kinds], solution };
    if (mode !== 'read') return question(base, mode);
    const faulty = plant(rng, voicing, solution, chords, key, params.errors);
    if (!faulty) continue;
    return question({ ...base, faulty, choices: shuffle(rng, [...NCT_ERRORS]) }, mode);
  }
  throw new Error('No embellishing question fits these settings');
}

const labelsOf = (d: Pick<EmbellishData, 'text' | 'key'>) =>
  chordsOf(d.text, d.key).map((c) => romanLabel(c.analysis));

/** The passage on a grand staff, NCTs and all; `marks` by column, then voice. */
function chorale(
  d: Pick<EmbellishData, 'key' | 'voicing'>,
  ncts: Ncts,
  marks: (column: number, voice: number) => NotationMark | undefined = () => undefined,
): Notation {
  return {
    clef: 'grand',
    keySignature: d.key,
    columns: d.voicing.map((v, i): NotatedColumn => ({
      notes: v.map((pitch, k) => {
        const mark = marks(i, k);
        const e = ncts[i]?.[k];
        return {
          pitch,
          voice: VOICE_NAMES[k],
          ...(mark ? { mark } : {}),
          ...(e ? { nct: { pitch: e.pitch, onBeat: e.onBeat } } : {}),
        };
      }),
    })),
  };
}

const sound = (voicing: Pitch[][], ncts: Ncts): TimedSound => ({
  notes: choraleSound(voicing.map((voices, i) => ({ voices, ncts: ncts[i] ?? [] }))),
});

const steps = (voicing: Pitch[][]) => voicing.map((v) => v.map(pitchToMidi));

const ERROR_NAMES: Readonly<Record<NctError, string>> = {
  parallelFifths: RULES.parallelFifths.name,
  parallelOctaves: RULES.parallelOctaves.name,
  nctClash: RULES.nctClash.name,
  nonChordTone: RULES.nonChordTone.name,
};

function kindsText(kinds: readonly NctKind[]): string {
  if (kinds.length === 0) return '';
  const names = kinds.map((k) => `a ${NCT_NAMES[k]}`);
  return `, including ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}` : (names[0] ?? '')}`;
}

function question(d: EmbellishData, mode: Mode): Question<EmbellishData> {
  const labels = labelsOf(d);
  const where = `In ${formatKey(d.key)}: ${labels.join(' – ')}.`;
  const id = `${keyId(d.key)}-${d.text.replace(/\s+/g, '_')}-nct-${mode}${d.faulty ? `-${d.faulty.error}-${String(d.faulty.column)}${String(d.faulty.voice)}` : `-${String(d.count)}${d.kinds.join('')}`}`;
  if (mode === 'read') {
    const faulty = d.faulty as NonNullable<EmbellishData['faulty']>;
    return {
      id,
      generator: embellishGenerator.id,
      mode,
      prompt: {
        text: `${where} One non-chord tone breaks a rule. Which rule?`,
        staff: chorale(d, faulty.ncts),
        audio: steps(d.voicing),
        timed: sound(d.voicing, faulty.ncts),
      },
      input: {
        kind: 'choice',
        options: (d.choices ?? []).map((r) => ({ id: r, label: ERROR_NAMES[r] })),
      },
      data: d,
    };
  }
  return {
    id,
    generator: embellishGenerator.id,
    mode,
    prompt: {
      text: `${where} Add ${String(d.count)} non-chord tone${d.count === 1 ? '' : 's'}${kindsText(d.kinds)}, without voice-leading errors. Select a note, then choose one for it.`,
      audio: steps(d.voicing),
    },
    input: {
      kind: 'satb',
      keySignature: d.key,
      given: d.voicing,
      labels,
      offerNcts: true,
      notesLocked: true,
    },
    data: d,
  };
}

function checkFound(q: Question<EmbellishData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Embellishing questions don't take ${answer.kind}`);
  const d = q.data;
  const faulty = d.faulty as NonNullable<EmbellishData['faulty']>;
  const chords = chordsOf(d.text, d.key);
  const v = voiceLeadingErrors(check(d.voicing, faulty.ncts, chords, d.key)).find(
    (x) => x.rule === faulty.error,
  );
  const bad = faulty.ncts[faulty.column]?.[faulty.voice];
  const name = ERROR_NAMES[faulty.error];
  const given = answer.id as NctError;
  const correct = given === faulty.error;
  const fix = bad
    ? ` Without the ${VOICE_NAMES[faulty.voice] ?? ''}'s ${formatPitch(bad.pitch)} in chord ${String(faulty.column + 1)}, it's fine.`
    : '';
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes.' : `It's ${name.toLowerCase()}, not ${ERROR_NAMES[given].toLowerCase()} (§${RULES[faulty.error].section}).`} ${v?.message ?? ''}${fix}`,
      answer: chorale(d, faulty.ncts, (c, k) =>
        c === faulty.column && k === faulty.voice ? 'wrong' : undefined,
      ),
      audio: steps(d.voicing),
      timed: sound(d.voicing, d.solution),
    },
    ...(correct
      ? {}
      : { confusion: { topic: 'nctError', expected: name, given: ERROR_NAMES[given] } }),
  };
}

function checkWritten(q: Question<EmbellishData>, answer: Answer): CheckResult {
  if (answer.kind !== 'satb') throw new Error(`Embellishing doesn't take ${answer.kind}`);
  const d = q.data;
  const chords = chordsOf(d.text, d.key);
  const ncts: Ncts = d.voicing.map((_, i) =>
    [0, 1, 2, 3].map((k) => {
      const e = answer.ncts?.[i]?.[k];
      return e ? { pitch: e.pitch, onBeat: e.onBeat } : null;
    }),
  );
  const found = check(d.voicing, ncts, chords, d.key);
  const errors = voiceLeadingErrors(found);
  const kinds = nctKinds(
    d.voicing.map((v, i) => ({ voices: v as unknown as FourVoices, ncts: ncts[i] ?? [] })),
  );
  const named = kinds.flat().filter((k): k is string => k !== null);
  const problems: string[] = [];
  const placed = ncts.flat().filter((e) => e).length;
  if (placed < d.count)
    problems.push(
      `You added ${String(placed)} non-chord tone${placed === 1 ? '' : 's'}; ${String(d.count)} were asked for.`,
    );
  for (const k of d.kinds) {
    if (!named.includes(NCT_NAMES[k])) problems.push(`There's no ${NCT_NAMES[k]}.`);
  }
  const marks = new Map<string, NotationMark>();
  for (const e of errors)
    for (const c of [e.chord, ...(e.from !== undefined ? [e.from] : [])])
      for (const n of e.voices)
        marks.set(`${String(c)}:${String(VOICE_NAMES.indexOf(n))}`, 'wrong');
  const correct = problems.length === 0 && errors.length === 0;
  const findings = [...problems, ...errors.map((e) => e.message)];
  const yours = chorale(
    d,
    ncts,
    (c, k) => marks.get(`${String(c)}:${String(k)}`) ?? (correct ? 'correct' : undefined),
  );
  const list = named.length > 0 ? ` Your non-chord tones: ${named.join(', ')}.` : '';
  const first = errors[0];
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: no voice-leading errors.${list}`
        : `${findings.slice(0, 3).join(' ')}${findings.length > 3 ? ` (and ${String(findings.length - 3)} more)` : ''} Here is one way to do it.`,
      answer: correct ? yours : chorale(d, d.solution),
      ...(correct ? {} : { given: yours }),
      audio: steps(d.voicing),
      timed: sound(d.voicing, correct ? ncts : d.solution),
    },
    ...(!correct
      ? {
          confusion: {
            topic: 'nctPlacement',
            expected: 'No errors',
            given: first ? RULES[first.rule].name : 'Too few non-chord tones',
          },
        }
      : {}),
  };
}

function solve(q: Question<EmbellishData>): Answer {
  const d = q.data;
  if (q.mode === 'read')
    return { kind: 'choice', id: (d.faulty as NonNullable<EmbellishData['faulty']>).error };
  return { kind: 'satb', columns: d.voicing, ncts: copyNcts(d.solution) };
}

export const embellishGenerator: Generator<EmbellishParams, EmbellishData> = {
  id: 'embellish',
  modes: ['write', 'read'],
  parse: (params) => {
    const parsed = parseWith(embellishParamsSchema, params);
    for (const text of parsed.progressions) {
      chordsOf(text, { tonic: { letter: 'C', accidental: 0 }, mode: modeOf(text) });
    }
    return parsed;
  },
  focus: (params, c) => {
    if (c.topic !== 'nctError') return null;
    const rule = (label: string) => NCT_ERRORS.find((r) => ERROR_NAMES[r] === label);
    const pair = confusedPair(rule(c.expected), rule(c.given));
    return pair ? { ...params, errors: pair } : null;
  },
  generate,
  check: (q, a) => (q.mode === 'read' ? checkFound(q, a) : checkWritten(q, a)),
  solve,
};
