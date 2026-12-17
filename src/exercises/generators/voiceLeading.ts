/**
 * Four-part writing (book ch. 26–27 and 29, M7; DECISIONS.md "M7 decisions", "M7b decisions"). A progression of Roman numerals, and
 * the voice-leading checker (`engine/voiceLeading.ts`) as the judge:
 * - write: realize the numerals in four parts on a grand staff (SatbEntry). Right when every chord is the
 *          right chord over the right bass, spelled as the key spells it, and the checker finds no errors
 *          (warnings are style advice and don't fail it). `givenBass` writes the bass in first.
 * - play:  the same, played in on a keyboard, one chord at a time (spelled from the chords).
 * - read:  find the error: a correct voicing with one note moved so that it breaks exactly one rule → which
 *          rule? The choices are rule names.
 * - hear:  hear the error: the progression twice, once with parallel 5ths or octaves → which time?
 *
 * The faulty versions come from moving one upper voice of the app's own voicing to another chord tone and
 * keeping the moves the checker says break one rule from `errors` and nothing else.
 */
import { z } from 'zod';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import {
  formatPitch,
  type Pitch,
  pitchClass,
  pitchToMidi,
  samePitchName,
} from '../../engine/pitch';
import { parseProgression, type ProgressionChord, voiceAnalysed } from '../../engine/progression';
import {
  ALL_RULES,
  checkVoiceLeading,
  type FourVoices,
  RULES,
  type RuleId,
  TRIAD_RULES,
  VOICE_NAMES,
  VOICE_RANGES,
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
  type NotationMark,
  type Notation,
  type Question,
} from '../framework/types';
import { keyCadence, randomKey, romanLabel } from './harmony';
import { parseWith } from './shared';

/** Errors a "find the error" question can plant: ones a single moved note makes, and the book names. */
export const PLANTABLE_ERRORS = [
  'parallelFifths',
  'parallelOctaves',
  'doubledLeadingTone',
  'leadingTone',
  'seventh',
  'doubledSeventh',
  'spacing',
  'crossing',
  'incomplete',
  'augmentedMelodic',
  'chromaticTendency',
] as const satisfies readonly RuleId[];
type PlantableError = (typeof PLANTABLE_ERRORS)[number];

/**
 * The errors a warning looks like: a "find the error" question offers them last among the wrong choices, since
 * the warning makes them look half right (a leading tone that falls in an inner voice is "unresolved", in a way).
 */
const RESEMBLES: Partial<Record<RuleId, readonly PlantableError[]>> = {
  leadingToneInner: ['leadingTone'],
  overlap: ['crossing'],
  bassSpacing: ['spacing'],
  unequalFifths: ['parallelFifths'],
  hidden: ['parallelFifths', 'parallelOctaves'],
  omittedFifth: ['incomplete'],
  doubling: ['doubledLeadingTone', 'doubledSeventh'],
  mixtureSixth: ['chromaticTendency'],
};

/**
 * Each error's usual look-alike, always offered beside it: with only one of a pair among the choices, the pair
 * gives the answer away (review of M7b: a hidden-5th warning used to take parallel octaves out of a parallel 5ths
 * question).
 */
const PARTNER: Partial<Record<PlantableError, PlantableError>> = {
  parallelFifths: 'parallelOctaves',
  parallelOctaves: 'parallelFifths',
  doubledLeadingTone: 'doubledSeventh',
  doubledSeventh: 'doubledLeadingTone',
  leadingTone: 'seventh',
  seventh: 'leadingTone',
};

/** What "hear the error" plants: the errors you can hear. */
const AUDIBLE: readonly PlantableError[] = ['parallelFifths', 'parallelOctaves'];

export const DEFAULT_VOICE_LEADING_PROGRESSIONS = [
  'I IV V I',
  'I ii6 V I',
  'I vi IV V I',
  'I IV I6 V I',
  'I ii V I',
];

export const voiceLeadingParamsSchema = z.strictObject({
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  progressions: z.array(z.string()).min(1).default(DEFAULT_VOICE_LEADING_PROGRESSIONS),
  /** Which rules are checked: chapter 26's (triads) or all of them (chapter 27, sevenths). */
  rules: z.enum(['triads', 'all']).default('triads'),
  /** Write and play: the bass is written in for you. */
  givenBass: z.boolean().default(false),
  /** Read: the errors a question may plant (hear always plants parallels). */
  errors: z.array(z.enum(PLANTABLE_ERRORS)).min(1).default(['parallelFifths', 'parallelOctaves']),
});

export type VoiceLeadingParams = z.infer<typeof voiceLeadingParamsSchema>;

export interface VoiceLeadingData {
  key: KeyContext;
  /** The progression as given in the params. */
  text: string;
  rules: VoiceLeadingParams['rules'];
  /** A correct realization, bass first. */
  voicing: Pitch[][];
  /** Read and hear: the voicing with one error planted, and where it is. */
  faulty?: { voicing: Pitch[][]; error: PlantableError; column: number; voice: number };
  /** Read: the rules offered. Hear: whether the faulty version plays first. */
  choices?: PlantableError[];
  faultyFirst?: boolean;
}

/** A progression is in minor when it starts on the minor tonic, i (not iii or iv). */
export const modeOf = (text: string) => (/^i(?![iv])/.test(text.trim()) ? 'minor' : 'major');

export function chordsOf(text: string, key: KeyContext): ProgressionChord[] {
  const parsed = parseProgression(text, key);
  if (!parsed.ok) throw new Error(`Progression "${text}": ${parsed.error}`);
  return parsed.chords;
}

const ruleList = (r: VoiceLeadingParams['rules']) => (r === 'all' ? ALL_RULES : TRIAD_RULES);

/** The checker's findings for a voicing read as the progression's chords. */
function check4(
  voicing: readonly (readonly Pitch[])[],
  chords: readonly ProgressionChord[],
  key: KeyContext,
  rules: VoiceLeadingParams['rules'],
): Violation[] {
  return checkVoiceLeading(
    voicing.map((v, i) => {
      const c = chords[i] as ProgressionChord;
      return { voices: v as unknown as FourVoices, chord: c.chord, analysis: c.analysis };
    }),
    key,
    ruleList(rules),
  );
}

/** Every voicing with one upper voice moved to another chord tone within its range, a 6th either way. */
function oneNoteChanges(
  voicing: readonly Pitch[][],
  chords: readonly ProgressionChord[],
): { voicing: Pitch[][]; column: number; voice: number }[] {
  const out: { voicing: Pitch[][]; column: number; voice: number }[] = [];
  voicing.forEach((column, i) => {
    const tones = (chords[i] as ProgressionChord).chord.tones;
    for (let voice = 1; voice < 4; voice++) {
      const here = column[voice] as Pitch;
      const [low, high] = VOICE_RANGES[VOICE_NAMES[voice] as (typeof VOICE_NAMES)[number]];
      for (const tone of tones) {
        for (const octave of [here.octave - 1, here.octave, here.octave + 1]) {
          const p: Pitch = { ...tone, octave };
          const m = pitchToMidi(p);
          if (m === pitchToMidi(here) || m < low || m > high) continue;
          if (Math.abs(m - pitchToMidi(here)) > 9) continue;
          const changed = voicing.map((c) => [...c]);
          (changed[i] as Pitch[])[voice] = p;
          out.push({ voicing: changed, column: i, voice });
        }
      }
    }
  });
  return out;
}

/**
 * The errors a moved note makes. The correct voicing has none, so a change in chord `i` can only break rules at
 * chord `i` and the motions into and out of it: the checker reads chords `i-1` to `i+2` (so `i` and `i+1` keep
 * their neighbours) and only the findings at `i` and `i+1` count.
 */
function changeErrors(
  change: { voicing: Pitch[][]; column: number },
  chords: readonly ProgressionChord[],
  key: KeyContext,
  rules: VoiceLeadingParams['rules'],
): Set<RuleId> {
  const start = Math.max(0, change.column - 1);
  const end = Math.min(chords.length, change.column + 3);
  const at = change.column - start;
  const found = check4(change.voicing.slice(start, end), chords.slice(start, end), key, rules);
  return new Set(
    voiceLeadingErrors(found)
      .filter((v) => v.chord === at || v.chord === at + 1)
      .map((v) => v.rule),
  );
}

type Change = ReturnType<typeof oneNoteChanges>[number];

/** Every one-note change that breaks exactly one rule, by rule, for a progression in a key (cached). */
const PLANTABLE = new Map<string, Map<PlantableError, Change[]>>();

function plantable(
  voicing: Pitch[][],
  chords: readonly ProgressionChord[],
  key: KeyContext,
  rules: VoiceLeadingParams['rules'],
  text: string,
): Map<PlantableError, Change[]> {
  const id = `${keyId(key)}|${text}|${rules}`;
  const cached = PLANTABLE.get(id);
  if (cached) return cached;
  const allowed = new Set<RuleId>(ruleList(rules));
  const byRule = new Map<PlantableError, Change[]>();
  for (const change of oneNoteChanges(voicing, chords)) {
    const kinds = changeErrors(change, chords, key, rules);
    const [only] = [...kinds];
    if (kinds.size !== 1 || only === undefined || !allowed.has(only)) continue;
    if (!(PLANTABLE_ERRORS as readonly RuleId[]).includes(only)) continue;
    const rule = only as PlantableError;
    byRule.set(rule, [...(byRule.get(rule) ?? []), change]);
  }
  if (PLANTABLE.size >= 500) PLANTABLE.delete(PLANTABLE.keys().next().value as string);
  PLANTABLE.set(id, byRule);
  return byRule;
}

/** One planted error from `wanted`, or null when no single move makes just one of them. */
function plant(
  rng: Rng,
  voicing: Pitch[][],
  chords: readonly ProgressionChord[],
  key: KeyContext,
  rules: VoiceLeadingParams['rules'],
  wanted: readonly PlantableError[],
  text: string,
): VoiceLeadingData['faulty'] | null {
  const all = plantable(voicing, chords, key, rules, text);
  const kinds = [...all.keys()].filter((r) => wanted.includes(r)).sort();
  if (kinds.length === 0) return null;
  const error = pick(rng, kinds);
  const change = pick(rng, all.get(error) ?? []);
  return {
    voicing: change.voicing.map((c) => c.map((p) => ({ ...p }))),
    column: change.column,
    voice: change.voice,
    error,
  };
}

function generate(rng: Rng, params: VoiceLeadingParams, mode: Mode): Question<VoiceLeadingData> {
  for (let tries = 0; tries < 100; tries++) {
    const text = pick(rng, params.progressions);
    const key = randomKey(rng, [modeOf(text)], params.maxKeyAccidentals);
    const chords = chordsOf(text, key);
    const voicing = voiceAnalysed(chords);
    // The app's voicings pass the checker (voiceLeading.test.ts); a progression that can't is skipped.
    if (voiceLeadingErrors(check4(voicing, chords, key, params.rules)).length > 0) continue;
    const base: VoiceLeadingData = { key, text, rules: params.rules, voicing };
    if (mode === 'write' || mode === 'play') return question(base, mode, params.givenBass);
    const wanted = mode === 'hear' ? AUDIBLE : params.errors;
    const faulty = plant(rng, voicing, chords, key, params.rules, wanted, text);
    if (!faulty) continue;
    if (mode === 'hear') {
      return question({ ...base, faulty, faultyFirst: rng.next() < 0.5 }, mode, false);
    }
    const found = check4(faulty.voicing, chords, key, params.rules);
    // A rule broken in the passage can't be a wrong choice (by construction only the planted one is, but say so).
    const broken = new Set(voiceLeadingErrors(found).map((v) => v.rule));
    const warned = new Set(
      found.flatMap((v) => (v.severity === 'warning' ? (RESEMBLES[v.rule] ?? []) : [])),
    );
    const offered = (e: PlantableError) =>
      e !== faulty.error && ruleList(params.rules).includes(e) && !broken.has(e);
    const partner = PARTNER[faulty.error];
    const others = PLANTABLE_ERRORS.filter((e) => offered(e) && e !== partner);
    // Wrong choices: the answer's look-alike, then the drill's other errors, then any others its rules cover;
    // each group with the ones a warning makes look half right last.
    const ordered = (es: PlantableError[]) =>
      shuffle(rng, es).sort((x, y) => Number(warned.has(x)) - Number(warned.has(y)));
    const near = ordered(others.filter((e) => params.errors.includes(e)));
    const far = ordered(others.filter((e) => !params.errors.includes(e)));
    const first = partner && offered(partner) ? [partner] : [];
    const choices = shuffle(rng, [faulty.error, ...[...first, ...near, ...far].slice(0, 3)]);
    return question({ ...base, faulty, choices }, mode, false);
  }
  throw new Error('No four-part question fits these settings');
}

function labelsOf(d: Pick<VoiceLeadingData, 'text' | 'key'>): string[] {
  return chordsOf(d.text, d.key).map((c) => romanLabel(c.analysis));
}

const midis = (voicing: readonly (readonly Pitch[])[]) => voicing.map((v) => v.map(pitchToMidi));

/** A voicing as a chorale on the grand staff; `marks` by column, then voice. */
function chorale(
  d: Pick<VoiceLeadingData, 'key'>,
  voicing: readonly (readonly (Pitch | null)[])[],
  marks: (column: number, voice: number) => NotationMark | undefined = () => undefined,
): Notation {
  return {
    clef: 'grand',
    keySignature: d.key,
    columns: voicing.map((v, i): NotatedColumn => ({
      notes: v.flatMap((pitch, k) => {
        if (!pitch) return [];
        const mark = marks(i, k);
        return [{ pitch, voice: VOICE_NAMES[k], ...(mark ? { mark } : {}) }];
      }),
    })),
  };
}

function question(d: VoiceLeadingData, mode: Mode, givenBass: boolean): Question<VoiceLeadingData> {
  const labels = labelsOf(d);
  const where = `In ${formatKey(d.key)}: ${labels.join(' – ')}.`;
  const id = `${keyId(d.key)}-${d.text.replace(/\s+/g, '_')}-${mode}${d.faulty ? `-${d.faulty.error}-${String(d.faulty.column)}${String(d.faulty.voice)}` : ''}`;
  if (mode === 'write' || mode === 'play') {
    const given = d.voicing.map((v) =>
      givenBass ? [v[0] ?? null, null, null, null] : [null, null, null, null],
    );
    return {
      id: `${id}${givenBass ? '-bass' : ''}`,
      generator: voiceLeadingGenerator.id,
      mode,
      prompt: {
        text:
          mode === 'play'
            ? `${where} Play it in four parts, one chord at a time${givenBass ? ', over the bass given' : ''}. Move a note to another voice with Shift+1–4.`
            : `${where} Write it in four parts${givenBass ? ' above the bass given' : ''}, without voice-leading errors.`,
      },
      input: { kind: 'satb', keySignature: d.key, given, labels },
      data: d,
    };
  }
  const faulty = d.faulty as NonNullable<VoiceLeadingData['faulty']>;
  if (mode === 'hear') {
    const [first, second] = d.faultyFirst
      ? [faulty.voicing, d.voicing]
      : [d.voicing, faulty.voicing];
    return {
      id,
      generator: voiceLeadingGenerator.id,
      mode,
      prompt: {
        text: `${where} You'll hear it twice. One time it has parallel 5ths or octaves. Which time?`,
        context: keyCadence(d.key),
        audio: [...midis(first), [], ...midis(second)],
      },
      input: {
        kind: 'choice',
        options: [
          { id: 'first', label: 'The first time', key: '1' },
          { id: 'second', label: 'The second time', key: '2' },
        ],
      },
      data: d,
    };
  }
  return {
    id,
    generator: voiceLeadingGenerator.id,
    mode,
    prompt: {
      text: `${where} One rule is broken. Which one?`,
      staff: chorale(d, faulty.voicing),
      audio: midis(faulty.voicing),
    },
    input: {
      kind: 'choice',
      options: (d.choices ?? []).map((r) => ({ id: r, label: RULES[r].name })),
    },
    data: d,
  };
}

/** The planted error as the checker words it. */
function plantedViolation(d: VoiceLeadingData): Violation | undefined {
  const faulty = d.faulty;
  if (!faulty) return undefined;
  const chords = chordsOf(d.text, d.key);
  return voiceLeadingErrors(check4(faulty.voicing, chords, d.key, d.rules)).find(
    (v) => v.rule === faulty.error,
  );
}

function checkFound(q: Question<VoiceLeadingData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Four-part questions don't take ${answer.kind}`);
  const d = q.data;
  const faulty = d.faulty as NonNullable<VoiceLeadingData['faulty']>;
  const v = plantedViolation(d);
  const fixed = `${VOICE_NAMES[faulty.voice] ?? ''} in chord ${String(faulty.column + 1)}`;
  const was = faulty.voicing[faulty.column]?.[faulty.voice] ?? null;
  const should = d.voicing[faulty.column]?.[faulty.voice] ?? null;
  const fix =
    was && should
      ? ` Fixed: the ${fixed} goes to ${formatPitch(should)}, not ${formatPitch(was)}.`
      : '';
  const shownRight = chorale(d, d.voicing, (c, k) =>
    c === faulty.column && k === faulty.voice ? 'expected' : undefined,
  );
  if (q.mode === 'hear') {
    const correct = (answer.id === 'first') === d.faultyFirst;
    const when = d.faultyFirst ? 'the first time' : 'the second time';
    return {
      correct,
      feedback: {
        message: `${correct ? 'Yes: ' : ''}the parallels were ${when}. ${v?.message ?? ''}${fix} Hear the faulty version, then the right one.`,
        answer: shownRight,
        audio: [...midis(faulty.voicing), [], ...midis(d.voicing)],
        context: keyCadence(d.key),
      },
      ...(correct
        ? {}
        : {
            confusion: {
              topic: 'parallelsByEar',
              expected: `Parallels ${when}`,
              given: `Parallels ${d.faultyFirst ? 'the second time' : 'the first time'}`,
            },
          }),
    };
  }
  const given = answer.id as PlantableError;
  const correct = given === faulty.error;
  const name = RULES[faulty.error].name;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes.' : `It's ${name.toLowerCase()}, not ${RULES[given].name.toLowerCase()} (§${RULES[faulty.error].section}).`} ${v?.message ?? ''}${fix}`,
      answer: shownRight,
      audio: midis(d.voicing),
    },
    ...(correct
      ? {}
      : { confusion: { topic: 'voiceLeadingError', expected: name, given: RULES[given].name } }),
  };
}

/** Spells a played note as a chord tone with the same sound, if one has it. */
function respell(p: Pitch, tones: readonly Pick<Pitch, 'letter' | 'accidental'>[]): Pitch {
  const m = pitchToMidi(p);
  for (const t of tones) {
    for (const octave of [p.octave - 1, p.octave, p.octave + 1]) {
      const q: Pitch = { ...t, octave };
      if (pitchToMidi(q) === m) return q;
    }
  }
  return p;
}

function checkWritten(q: Question<VoiceLeadingData>, answer: Answer): CheckResult {
  if (answer.kind !== 'satb') throw new Error(`Four-part writing doesn't take ${answer.kind}`);
  const d = q.data;
  const chords = chordsOf(d.text, d.key);
  const labels = labelsOf(d);
  const problems: string[] = [];
  const marks = new Map<string, NotationMark>();
  const at = (c: number, v: number) => `${String(c)}:${String(v)}`;

  // Played notes are spelled as the chord spells them (a keyboard can't tell G♯ from A♭).
  const columns = chords.map((c, i) => {
    const slots = answer.columns[i] ?? [null, null, null, null];
    return [0, 1, 2, 3].map((v) => {
      const p = slots[v] ?? null;
      return p && q.mode === 'play' ? respell(p, c.chord.tones) : p;
    });
  });
  const extra = answer.columns.slice(chords.length).filter((c) => c.some((p) => p !== null));
  if (extra.length > 0)
    problems.push(
      `There are ${String(chords.length)} chords to write, not ${String(answer.columns.length)}.`,
    );

  columns.forEach((slots, i) => {
    const c = chords[i] as ProgressionChord;
    const missing = slots.flatMap((p, v) => (p ? [] : [VOICE_NAMES[v] as string]));
    if (missing.length > 0) {
      problems.push(`Chord ${String(i + 1)} (${labels[i] ?? ''}) has no ${missing.join(' or ')}.`);
      return;
    }
    const bass = slots[0] as Pitch;
    if (pitchClass(bass) !== pitchClass(c.chord.bass)) {
      marks.set(at(i, 0), 'wrong');
      problems.push(
        `Chord ${String(i + 1)} is ${labels[i] ?? ''}, so its bass is ${formatPitch({ ...c.chord.bass, octave: bass.octave }).replace(/\d+$/, '')}, not ${formatPitch(bass)}.`,
      );
    }
    if (q.mode === 'write') {
      slots.forEach((p, v) => {
        if (!p) return;
        const sound = c.chord.tones.find((t) => pitchClass(t) === pitchClass(p));
        if (sound && !samePitchName(sound, p)) {
          marks.set(at(i, v), 'wrong');
          problems.push(
            `In chord ${String(i + 1)}, ${formatPitch(p)} is spelled ${formatPitch({ ...sound, octave: p.octave })} in ${labels[i] ?? 'this chord'}.`,
          );
        }
      });
    }
  });

  const complete = columns.every((c) => c.every((p) => p !== null));
  const found = complete ? check4(columns, chords, d.key, d.rules) : [];
  const errors = voiceLeadingErrors(found);
  const warnings = found.filter((f) => f.severity === 'warning');
  for (const e of errors) {
    for (const [c, v] of [e.chord, e.from].flatMap((c) =>
      c === undefined ? [] : e.voices.map((n) => [c, VOICE_NAMES.indexOf(n)] as const),
    ))
      marks.set(at(c, v), 'wrong');
  }
  const correct = problems.length === 0 && errors.length === 0;
  const findings = [...problems, ...errors.map((e) => e.message)];
  const shown = findings.slice(0, 3).join(' ');
  const more = findings.length > 3 ? ` (and ${String(findings.length - 3)} more)` : '';
  const style =
    warnings.length > 0
      ? ` Style notes, not errors: ${warnings
          .slice(0, 2)
          .map((w) => w.message)
          .join(' ')}`
      : '';
  const yours = chorale(
    d,
    columns,
    (c, v) => marks.get(at(c, v)) ?? (correct ? 'correct' : undefined),
  );
  const first = errors[0];
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: ${labels.join(' – ')} with no voice-leading errors.${style}`
        : `${shown}${more} Here is one good way to write it.`,
      answer: correct ? yours : chorale(d, d.voicing),
      ...(correct ? {} : { given: yours }),
      audio: midis(correct ? (columns as Pitch[][]) : d.voicing),
    },
    ...(!correct && first
      ? {
          confusion: {
            topic: 'partWriting',
            expected: 'No errors',
            given: RULES[first.rule].name,
          },
        }
      : {}),
  };
}

function check(q: Question<VoiceLeadingData>, answer: Answer): CheckResult {
  return q.mode === 'write' || q.mode === 'play' ? checkWritten(q, answer) : checkFound(q, answer);
}

function solve(q: Question<VoiceLeadingData>): Answer {
  const d = q.data;
  if (q.mode === 'write' || q.mode === 'play') return { kind: 'satb', columns: d.voicing };
  if (q.mode === 'hear') return { kind: 'choice', id: d.faultyFirst ? 'first' : 'second' };
  return { kind: 'choice', id: (d.faulty as NonNullable<VoiceLeadingData['faulty']>).error };
}

export const voiceLeadingGenerator: Generator<VoiceLeadingParams, VoiceLeadingData> = {
  id: 'voiceLeading',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => {
    const parsed = parseWith(voiceLeadingParamsSchema, params);
    for (const text of parsed.progressions) {
      const key: KeyContext = { tonic: { letter: 'C', accidental: 0 }, mode: modeOf(text) };
      chordsOf(text, key);
    }
    return parsed;
  },
  focus: (params, c) => {
    if (c.topic !== 'voiceLeadingError') return null;
    const rule = (label: string) => PLANTABLE_ERRORS.find((r) => RULES[r].name === label);
    const pair = confusedPair(rule(c.expected), rule(c.given));
    return pair ? { ...params, errors: pair } : null;
  },
  generate,
  check,
  solve,
};
