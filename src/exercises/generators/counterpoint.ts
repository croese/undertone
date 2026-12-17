/**
 * Species counterpoint (book ch. 30, M7c; DECISIONS.md "M7c decisions"), with the counterpoint checker
 * (`engine/counterpoint.ts`) as the judge:
 * - write: write a counterpoint of the drill's species against a cantus firmus (CounterpointEntry). Right when
 *          every note is written and the checker finds no errors (warnings are advice and don't fail it).
 * - read:  find the error: a correct counterpoint with one note changed so that it breaks exactly one rule
 *          → which rule? The choices are rule names, the answer's usual look-alike always among them.
 *
 * The cantus firmi are Fux's and Undertone's own (`content/cantusFirmi.ts`), at their written pitch: what a
 * question varies is the c.f., the side the counterpoint is on, and (read) the planted error.
 */
import { z } from 'zod';
import { CANTUS_FIRMI, cantusFirmus, FUX_IDS } from '../cantusFirmi';
import {
  checkCounterpoint,
  counterpointErrors,
  counterpointSound,
  cpCandidates,
  type CpExercise,
  cpRhythm,
  type CpLine,
  type CpMark,
  CP_RULES,
  type CpRuleId,
  cpStaffLines,
  isConsonant,
  isPerfectConsonance,
  modeKey,
  modeLabel,
  solveCounterpoint,
  type Species,
} from '../../engine/counterpoint';
import { intervalBetween, transpose } from '../../engine/interval';
import { signatureCount } from '../../engine/key';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  type PitchName,
  pitchToMidi,
  samePitch,
  samePitchName,
} from '../../engine/pitch';
import { createRng, pick, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type Notation,
  type Question,
  type TimedSound,
} from '../framework/types';
import { parseWith } from './shared';

/** Errors a "find the error" question can plant: ones a single changed note makes. */
export const CP_PLANTABLE = [
  'cpDissonance',
  'cpWeakDissonance',
  'cpSuspension',
  'cpParallel',
  'cpDirect',
  'cpDownbeatParallels',
  'cpImperfectRun',
  'cpLeap',
  'cpRepeated',
  'cpTritoneOutline',
  'cpCadence',
] as const satisfies readonly CpRuleId[];
type CpPlantable = (typeof CP_PLANTABLE)[number];

/** Each error's usual look-alike, offered beside it (see voiceLeading.ts PARTNER). */
const PARTNER: Partial<Record<CpPlantable, CpPlantable>> = {
  cpParallel: 'cpDirect',
  cpDirect: 'cpParallel',
  cpDownbeatParallels: 'cpParallel',
  cpDissonance: 'cpWeakDissonance',
  cpWeakDissonance: 'cpDissonance',
  cpSuspension: 'cpDissonance',
  cpLeap: 'cpTritoneOutline',
  cpTritoneOutline: 'cpLeap',
  cpImperfectRun: 'cpParallel',
  cpRepeated: 'cpLeap',
  cpCadence: 'cpLeap',
};

const SPECIES_WORDS: Record<Species, string> = {
  1: 'first-species (note against note)',
  2: 'second-species (two half notes a bar)',
  3: 'third-species (four quarter notes a bar)',
  4: 'fourth-species (tied half notes)',
};

export const counterpointParamsSchema = z.strictObject({
  species: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(1),
  /** Cantus firmus ids from content/cantusFirmi.ts; Fux's six by default. */
  cantusFirmi: z
    .array(z.string())
    .min(1)
    .default([...FUX_IDS]),
  /** Where the counterpoint goes; fourth species is always above. */
  position: z.enum(['above', 'below', 'either']).default('above'),
  /**
   * Move the c.f. to another final, the mode kept, in keys with at most this many sharps or flats (0: as written).
   * D dorian may become E dorian (two sharps) or G dorian (one flat).
   */
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
  /** Read: the errors a question may plant (those the species can have). */
  errors: z
    .array(z.enum(CP_PLANTABLE))
    .min(1)
    .default([...CP_PLANTABLE]),
});

export type CounterpointParams = z.infer<typeof counterpointParamsSchema>;

export interface CounterpointData {
  cf: string;
  /** The final the c.f. was moved to (its mode kept); absent: as written. */
  final?: PitchName;
  species: Species;
  cfAbove: boolean;
  /** A correct counterpoint: the model answer. */
  solution: Pitch[];
  /** Read: the solution with one note changed, which, and the rule it breaks. */
  faulty?: { line: Pitch[]; slot: number; error: CpPlantable };
  choices?: CpPlantable[];
}

type Setting = Pick<CounterpointData, 'cf' | 'final' | 'species' | 'cfAbove'>;

/** Every note of a pitch name with at most one sharp or flat. */
const FINALS: PitchName[] = (['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const).flatMap((letter) =>
  [-1, 0, 1].map((accidental) => ({ letter, accidental })),
);

/** The c.f.'s notes moved so it ends on `final` (the nearest one, up or down), or null if it can't be. */
function moved(notes: readonly Pitch[], final: PitchName): Pitch[] | null {
  const from = notes[0];
  if (!from) return null;
  const options = [from.octave - 1, from.octave, from.octave + 1].map((octave) => ({
    ...final,
    octave,
  }));
  const to = options.reduce((best, q) =>
    Math.abs(pitchToMidi(q) - pitchToMidi(from)) < Math.abs(pitchToMidi(best) - pitchToMidi(from))
      ? q
      : best,
  );
  const up = pitchToMidi(to) >= pitchToMidi(from);
  const shift = up ? intervalBetween(from, to) : intervalBetween(to, from);
  const out = notes.map((p) => transpose(p, shift, up ? 'up' : 'down'));
  return out.every((p) => Math.abs(p.accidental) <= 1) ? out : null;
}

/** The finals a c.f. can move to within `max` sharps or flats (its own included). */
function finalsFor(id: string, max: number): PitchName[] {
  const cf = cantusFirmus(id);
  if (!cf) return [];
  return FINALS.filter(
    (f) =>
      Math.abs(signatureCount(modeKey({ ...cf.mode, final: f }))) <= max &&
      moved(cf.notes, f) !== null,
  );
}

function exerciseOf(d: Setting): CpExercise {
  const cf = cantusFirmus(d.cf);
  if (!cf) throw new Error(`Unknown cantus firmus "${d.cf}"`);
  const notes = d.final ? moved(cf.notes, d.final) : cf.notes;
  if (!notes) throw new Error(`"${d.cf}" can't move to ${formatPitchName(d.final as PitchName)}`);
  return {
    cf: notes,
    mode: d.final ? { ...cf.mode, final: d.final } : cf.mode,
    species: d.species,
    cfAbove: d.cfAbove,
  };
}

/** Both parts as a score, with marks on the counterpoint's slots. */
function score(
  ex: CpExercise,
  line: CpLine,
  marks: readonly (CpMark | undefined)[] = [],
): Notation {
  return {
    clef: 'treble',
    keySignature: modeKey(ex.mode),
    columns: [],
    lines: cpStaffLines(ex, line, marks),
  };
}

const sound = (ex: CpExercise, line: CpLine): TimedSound => counterpointSound(ex, line);

/**
 * Whether changing a note to `p` could break `rule`, judged cheaply before the checker runs: a dissonance needs
 * a dissonant interval with the c.f., parallels a perfect one, a bad leap a leap… (so planting checks a few
 * dozen changes, not every note against every slot).
 */
function couldBreak(
  rule: CpPlantable,
  p: Pitch,
  slot: number,
  line: readonly Pitch[],
  against: readonly Pitch[],
  lastBars: boolean,
): boolean {
  const m = pitchToMidi(p);
  const near = [line[slot - 1], line[slot + 1]].filter((x): x is Pitch => !!x);
  switch (rule) {
    case 'cpDissonance':
    case 'cpWeakDissonance':
    case 'cpSuspension':
      return against.some((c) => !isConsonant(intervalBetween(p, c)));
    case 'cpParallel':
    case 'cpDirect':
    case 'cpDownbeatParallels':
      return against.some((c) => isPerfectConsonance(intervalBetween(p, c)));
    case 'cpImperfectRun':
      return against.some((c) => {
        const i = intervalBetween(p, c);
        return isConsonant(i) && !isPerfectConsonance(i);
      });
    case 'cpLeap':
    case 'cpTritoneOutline':
      return near.some((x) => Math.abs(pitchToMidi(x) - m) > 4);
    case 'cpRepeated':
      return near.some((x) => pitchToMidi(x) === m);
    case 'cpCadence':
      return lastBars;
  }
}

/** One change of one note of `line` that breaks `rule` and no other rule, or null. */
function plantOne(
  rng: Rng,
  ex: CpExercise,
  line: readonly Pitch[],
  rule: CpPlantable,
): { line: Pitch[]; slot: number } | null {
  const bars = new Map<number, number[]>();
  for (const e of cpRhythm(ex.species, ex.cf.length))
    if (e.source !== null) bars.set(e.source, [...(bars.get(e.source) ?? []), e.bar]);
  const candidates = cpCandidates(ex);
  const last = ex.cf.length - 1;
  let checks = 0;
  for (const slot of shuffle(
    rng,
    line.map((_, i) => i),
  )) {
    const here = line[slot] as Pitch;
    const inBars = bars.get(slot) ?? [];
    const against = inBars.map((b) => ex.cf[b] as Pitch);
    const lastBars = inBars.some((b) => b >= last - 1);
    for (const p of shuffle(rng, candidates)) {
      if (samePitch(p, here) || Math.abs(pitchToMidi(p) - pitchToMidi(here)) > 12) continue;
      if (!couldBreak(rule, p, slot, line, against, lastBars)) continue;
      if (++checks > 600) return null;
      const changed = line.map((x, i) => (i === slot ? p : x));
      const errors = counterpointErrors(checkCounterpoint(ex, changed));
      if (errors.length > 0 && errors.every((v) => v.rule === rule)) return { line: changed, slot };
    }
  }
  return null;
}

/**
 * Model solutions, `POOL` per exercise, each found from its own fixed seed and kept once found: a third-species
 * line takes a few ms to find, now and then half a second, and questions draw from these (the planted error still varies). Fixed seeds keep a
 * question the same for the same seed, whichever solutions were found before.
 */
const POOL = 4;
const SOLUTIONS = new Map<string, Pitch[] | null>();

function solutionFor(rng: Rng, d: Setting): Pitch[] | null {
  const k = Math.floor(rng.next() * POOL);
  const at = d.final ? formatPitchName(d.final) : '';
  const id = `${d.cf}|${at}|${String(d.species)}|${String(d.cfAbove)}|${String(k)}`;
  if (!SOLUTIONS.has(id)) {
    let seed = k + 1;
    for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    const fixed = createRng(seed);
    SOLUTIONS.set(
      id,
      solveCounterpoint(exerciseOf(d), () => fixed.next()),
    );
  }
  return SOLUTIONS.get(id) ?? null;
}

function generate(rng: Rng, params: CounterpointParams, mode: Mode): Question<CounterpointData> {
  for (let tries = 0; tries < 20; tries++) {
    const cf = pick(rng, params.cantusFirmi);
    const species = params.species;
    const cfAbove =
      species === 4
        ? false
        : params.position === 'either'
          ? rng.next() < 0.5
          : params.position === 'below';
    const own = cantusFirmus(cf)?.mode.final;
    const finals = params.maxKeyAccidentals > 0 ? finalsFor(cf, params.maxKeyAccidentals) : [];
    const to = finals.length > 0 ? pick(rng, finals) : undefined;
    const final = to && own && !samePitchName(to, own) ? to : undefined;
    const setting: Setting = { cf, species, cfAbove, ...(final ? { final } : {}) };
    const ex = exerciseOf(setting);
    const solution = solutionFor(rng, setting);
    if (!solution) continue;
    const base: CounterpointData = { ...setting, solution };
    if (mode === 'write') return question(base, mode);
    // The planted error: one of the drill's, tried in a random order until one can be planted.
    let faulty: CounterpointData['faulty'] = undefined;
    for (const error of shuffle(rng, params.errors)) {
      const change = plantOne(rng, ex, solution, error);
      if (change) {
        faulty = { ...change, error };
        break;
      }
    }
    if (!faulty) continue;
    const error = faulty.error;
    // Choices: the answer, its look-alike (if the drill has it), then the drill's other errors.
    const partner = PARTNER[error];
    const first = partner && params.errors.includes(partner) ? [partner] : [];
    const others = shuffle(
      rng,
      params.errors.filter((e) => e !== error && e !== partner),
    );
    const rest = shuffle(
      rng,
      CP_PLANTABLE.filter((e) => e !== error && e !== partner && !params.errors.includes(e)),
    );
    const choices = shuffle(rng, [error, ...[...first, ...others, ...rest].slice(0, 3)]);
    return question({ ...base, faulty, choices }, mode);
  }
  throw new Error('No counterpoint question fits these settings');
}

function where(d: CounterpointData): string {
  const cf = cantusFirmus(d.cf);
  const moved = d.final ? ' (moved from its written pitch)' : '';
  return `${cf?.source === 'fux' ? 'Fux’s' : 'A'} cantus firmus in ${modeLabel(exerciseOf(d).mode)}${moved}`;
}

function question(d: CounterpointData, mode: Mode): Question<CounterpointData> {
  const ex = exerciseOf(d);
  const side = d.cfAbove ? 'below' : 'above';
  const id = `${d.cf}${d.final ? `@${formatPitchName(d.final)}` : ''}-s${String(d.species)}-${side}-${mode}${d.faulty ? `-${d.faulty.error}-${String(d.faulty.slot)}` : ''}`;
  if (mode === 'write') {
    return {
      id,
      generator: counterpointGenerator.id,
      mode,
      prompt: {
        text: `${where(d)}. Write a ${SPECIES_WORDS[d.species]} counterpoint ${side} it, without breaking a rule.`,
      },
      input: { kind: 'counterpoint', exercise: ex },
      data: d,
    };
  }
  const faulty = d.faulty as NonNullable<CounterpointData['faulty']>;
  return {
    id,
    generator: counterpointGenerator.id,
    mode,
    prompt: {
      text: `${where(d)}, with a ${SPECIES_WORDS[d.species]} counterpoint ${side} it. One rule is broken. Which one?`,
      staff: score(ex, faulty.line),
      timed: sound(ex, faulty.line),
    },
    input: {
      kind: 'choice',
      options: (d.choices ?? []).map((r) => ({ id: r, label: CP_RULES[r].name })),
    },
    data: d,
  };
}

function checkFound(q: Question<CounterpointData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Counterpoint questions don't take ${answer.kind}`);
  const d = q.data;
  const ex = exerciseOf(d);
  const faulty = d.faulty as NonNullable<CounterpointData['faulty']>;
  const v = checkCounterpoint(ex, faulty.line).find((x) => x.rule === faulty.error);
  const was = faulty.line[faulty.slot];
  const should = d.solution[faulty.slot];
  const fix =
    was && should
      ? ` Fixed: note ${String(faulty.slot + 1)} is ${formatPitch(should)}, not ${formatPitch(was)}.`
      : '';
  const given = answer.id as CpPlantable;
  const correct = given === faulty.error;
  const rule = CP_RULES[faulty.error];
  const marks: (CpMark | undefined)[] = [];
  marks[faulty.slot] = 'expected';
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes.' : `It's ${rule.name.toLowerCase()}, not ${CP_RULES[given].name.toLowerCase()} (§${rule.section}).`} ${v?.message ?? ''}${fix}`,
      answer: score(ex, d.solution, marks),
      audio: [],
      timed: sound(ex, d.solution),
    },
    ...(correct
      ? {}
      : { confusion: { topic: 'cpError', expected: rule.name, given: CP_RULES[given].name } }),
  };
}

function checkWritten(q: Question<CounterpointData>, answer: Answer): CheckResult {
  if (answer.kind !== 'counterpoint')
    throw new Error(`Counterpoint writing doesn't take ${answer.kind}`);
  const d = q.data;
  const ex = exerciseOf(d);
  const line = d.solution.map((_, i) => answer.line[i] ?? null);
  const missing = line.filter((p) => p === null).length;
  const found = checkCounterpoint(ex, line);
  const errors = counterpointErrors(found);
  const warnings = found.filter((v) => v.severity === 'warning');
  const correct = missing === 0 && errors.length === 0;
  const marks: (CpMark | undefined)[] = line.map(() => (correct ? 'correct' : undefined));
  for (const e of errors) for (const s of e.slots) marks[s] = 'wrong';
  const problems = [
    ...(missing > 0
      ? [`${String(missing)} note${missing === 1 ? ' is' : 's are'} still to write.`]
      : []),
    ...errors.map((e) => e.message),
  ];
  const shown = problems.slice(0, 3).join(' ');
  const more = problems.length > 3 ? ` (and ${String(problems.length - 3)} more)` : '';
  const style =
    warnings.length > 0
      ? ` Style notes, not errors: ${warnings
          .slice(0, 2)
          .map((w) => w.message)
          .join(' ')}`
      : '';
  const yours = score(ex, line, marks);
  const first = errors[0];
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: a correct ${SPECIES_WORDS[d.species]} counterpoint.${style}`
        : `${shown}${more} Here is one correct counterpoint.`,
      answer: correct ? yours : score(ex, d.solution),
      ...(correct ? {} : { given: yours }),
      audio: [],
      timed: sound(ex, correct ? line : d.solution),
    },
    ...(!correct
      ? {
          confusion: {
            topic: 'counterpoint',
            expected: 'No errors',
            given: first ? CP_RULES[first.rule].name : 'Unfinished',
          },
        }
      : {}),
  };
}

function check(q: Question<CounterpointData>, answer: Answer): CheckResult {
  return q.mode === 'write' ? checkWritten(q, answer) : checkFound(q, answer);
}

function solve(q: Question<CounterpointData>): Answer {
  if (q.mode === 'write') return { kind: 'counterpoint', line: q.data.solution };
  return { kind: 'choice', id: (q.data.faulty as NonNullable<CounterpointData['faulty']>).error };
}

export const counterpointGenerator: Generator<CounterpointParams, CounterpointData> = {
  id: 'counterpoint',
  modes: ['read', 'write'],
  parse: (params) => {
    const parsed = parseWith(counterpointParamsSchema, params);
    for (const id of parsed.cantusFirmi) {
      if (!CANTUS_FIRMI.some((c) => c.id === id)) throw new Error(`Unknown cantus firmus "${id}"`);
    }
    return parsed;
  },
  focus: (params, c) => {
    if (c.topic !== 'cpError') return null;
    const rule = (label: string) => CP_PLANTABLE.find((r) => CP_RULES[r].name === label);
    const pair = confusedPair(rule(c.expected), rule(c.given));
    return pair ? { ...params, errors: pair } : null;
  },
  generate,
  check,
  solve,
};
