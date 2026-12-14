/**
 * Harmonic progressions (book ch. 9, M6a).
 * - read: complete the progression: one chord is missing ("I – vi – ? – V – I"); pick the chord that fits
 *         the harmonic flowchart on both sides (§9.4). The other options all break it somewhere.
 * - hear: a cadence sets up the key, then a progression plays → which one (from the drill's list).
 * Progressions are written as Roman numerals in the drill JSON; a lower-case first numeral means minor.
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { type Pitch, pitchToMidi } from '../../engine/pitch';
import {
  FUNCTION_NAMES,
  flowchartIssue,
  harmonicFunction,
  parseProgression,
} from '../../engine/progression';
import { diatonicChord, type RomanAnalysis, romanNumeral } from '../../engine/roman';
import { voiceProgression } from '../../engine/voicing';
import { pick, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { keyCadence, randomKey, romanLabel, romanSpoken } from './harmony';
import { parseWith } from './shared';

export const DEFAULT_PROGRESSIONS = [
  'I IV V I',
  'I ii V I',
  'I vi IV V',
  'I vi ii V',
  'I V vi IV',
  'I ii6 V7 I',
  'i iv V i',
  'i VI iv V',
  'i ii°6 V i',
];

export const progressionParamsSchema = z.strictObject({
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  progressions: z.array(z.string()).min(2).default(DEFAULT_PROGRESSIONS),
});

export type ProgressionParams = z.infer<typeof progressionParamsSchema>;

export interface ProgressionData {
  key: KeyContext;
  /** The progression as given in the params. */
  text: string;
  numerals: string[];
  /** Read: the missing chord's index. */
  blank: number;
  voicings: Pitch[][];
  /** Read: numerals offered for the blank; hear: progressions offered. */
  choices: string[];
}

/** A progression is in minor when it starts on the minor tonic, i (not iii or iv). */
const modeOf = (text: string) => (/^i(?![iv])/.test(text.trim()) ? 'minor' : 'major');

function analyses(numerals: readonly string[], key: KeyContext): RomanAnalysis[] {
  const parsed = parseProgression(numerals.join(' '), key);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.chords.map((c) => c.analysis);
}

function chordsOf(numerals: readonly string[], key: KeyContext): ChordId[] {
  const parsed = parseProgression(numerals.join(' '), key);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.chords.map((c) => c.chord);
}

/** Does a chord fit between two others (either may be missing at the ends)? */
function fitsBetween(
  before: RomanAnalysis | undefined,
  chord: RomanAnalysis,
  after: RomanAnalysis | undefined,
): boolean {
  return (
    (!before || flowchartIssue(before, chord) === null) &&
    (!after || flowchartIssue(chord, after) === null)
  );
}

/** The key's plain triads, as numerals: the options for a blank. */
function triadNumerals(key: KeyContext): string[] {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => {
    const a = romanNumeral(diatonicChord(key, d), key) as RomanAnalysis;
    return a.text;
  });
}

function generate(rng: Rng, params: ProgressionParams, mode: Mode): Question<ProgressionData> {
  const pool = params.progressions;
  for (let tries = 0; tries < 100; tries++) {
    const text = pick(rng, pool);
    const keyMode = modeOf(text);
    const key = randomKey(rng, [keyMode], params.maxKeyAccidentals);
    const numerals = text.trim().split(/\s+/);
    const list = analyses(numerals, key);
    const voicings = voiceProgression(chordsOf(numerals, key));
    if (mode === 'hear') {
      const others = shuffle(
        rng,
        pool.filter((p) => p !== text && modeOf(p) === keyMode),
      ).slice(0, 3);
      if (others.length === 0) continue;
      const choices = shuffle(rng, [text, ...others]);
      return question({ key, text, numerals, blank: -1, voicings, choices }, mode);
    }
    // Read: an inner chord whose neighbours both accept it, and wrong options that break the flow.
    const inner = numerals.map((_, i) => i).filter((i) => i > 0 && i < numerals.length - 1);
    const blank = pick(rng, inner.length > 0 ? inner : [numerals.length - 1]);
    const answer = list[blank] as RomanAnalysis;
    if (!fitsBetween(list[blank - 1], answer, list[blank + 1])) continue;
    const wrong = triadNumerals(key).filter((n) => {
      const a = analyses([n], key)[0] as RomanAnalysis;
      return a.text !== answer.text && !fitsBetween(list[blank - 1], a, list[blank + 1]);
    });
    if (wrong.length < 3) continue;
    const choices = shuffle(rng, [numerals[blank] as string, ...shuffle(rng, wrong).slice(0, 3)]);
    return question({ key, text, numerals, blank, voicings, choices }, mode);
  }
  throw new Error('No progression question fits these settings');
}

function question(d: ProgressionData, mode: Mode): Question<ProgressionData> {
  const labels = labelsOf(d.numerals, d.key);
  const shownLabels = labels.map((l, i) => (i === d.blank ? '?' : l)).join(' – ');
  return {
    id: `${keyId(d.key)}-${d.numerals.join('_')}-${String(d.blank)}-${mode}`,
    generator: progressionGenerator.id,
    mode,
    prompt:
      mode === 'hear'
        ? {
            text: 'The cadence sets up the key. Which progression comes after it?',
            context: keyCadence(d.key),
            audio: d.voicings.map((v) => v.map(pitchToMidi)),
          }
        : {
            text: `In ${formatKey(d.key)}: ${shownLabels}. Which chord fits where the question mark is?`,
            staff: shown(d),
          },
    input: {
      kind: 'choice',
      options: d.choices.map((id) => {
        if (mode === 'hear') return { id, label: labelsOf(id.split(/\s+/), d.key).join(' – ') };
        const a = analyses([id], d.key)[0] as RomanAnalysis;
        return { id, label: romanLabel(a), longLabel: romanSpoken(a) };
      }),
    },
    data: d,
  };
}

function labelsOf(numerals: readonly string[], key: KeyContext): string[] {
  return analyses(numerals, key).map(romanLabel);
}

/** The progression on a grand staff; in read mode the missing chord's column is left empty. */
function shown(d: ProgressionData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: 'grand',
    keySignature: d.key,
    columns: d.voicings.map((v, i) =>
      i === d.blank && !mark
        ? { notes: [] }
        : { notes: v.map((pitch) => ({ pitch, ...(mark && i === d.blank ? { mark } : {}) })) },
    ),
  };
}

/** "pre-dominant" for the chord a blank needs, from the chords that would fit. */
function neededFunction(d: ProgressionData): string {
  const list = analyses(d.numerals, d.key);
  const fitting = triadNumerals(d.key).filter((n) =>
    fitsBetween(list[d.blank - 1], analyses([n], d.key)[0] as RomanAnalysis, list[d.blank + 1]),
  );
  const names = fitting.map((n) => romanLabel(analyses([n], d.key)[0] as RomanAnalysis));
  return names.length > 0 ? ` Any of ${names.join(', ')} would fit there.` : '';
}

function check(q: Question<ProgressionData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Progression questions don't take ${answer.kind}`);
  const d = q.data;
  const labels = labelsOf(d.numerals, d.key);
  const audio = d.voicings.map((v) => v.map(pitchToMidi));
  if (q.mode === 'hear') {
    const correct = answer.id === d.text;
    const given = labelsOf(answer.id.split(/\s+/), d.key).join(' – ');
    const functions = analyses(d.numerals, d.key)
      .map((a, i, all) => harmonicFunction(a, all[i + 1]))
      .map((f) => (f ? FUNCTION_NAMES[f] : 'other'))
      .join(', ');
    return {
      correct,
      feedback: {
        message: correct
          ? `Yes: ${labels.join(' – ')} (${functions}).`
          : `It was ${labels.join(' – ')} (${functions}), not ${given}. Listen for where the bass moves and which chord sounds like home.`,
        answer: shown(d, correct ? 'correct' : 'expected'),
        audio,
        context: keyCadence(d.key),
      },
      ...(correct
        ? {}
        : {
            confusion: { topic: 'progression', expected: labels.join(' – '), given },
          }),
    };
  }
  const list = analyses(d.numerals, d.key);
  const given = analyses([answer.id], d.key)[0] as RomanAnalysis;
  const before = list[d.blank - 1];
  const after = list[d.blank + 1];
  const correct = fitsBetween(before, given, after);
  const want = labels[d.blank] ?? '';
  const issue =
    (before && flowchartIssue(before, given)) || (after && flowchartIssue(given, after)) || '';
  const fn = harmonicFunction(list[d.blank] as RomanAnalysis, after);
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: ${labels.map((l, i) => (i === d.blank ? romanLabel(given) : l)).join(' – ')}. ${romanLabel(given)} is ${fn ? FUNCTION_NAMES[fn] : 'the chord'} here.${neededFunction(d)}`
        : `${romanLabel(given)} doesn't fit: ${issue} The progression was ${labels.join(' – ')}, with ${want} as ${fn ? FUNCTION_NAMES[fn] : 'the missing chord'}.${neededFunction(d)}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio,
    },
    ...(correct
      ? {}
      : { confusion: { topic: 'flowchart', expected: want, given: romanLabel(given) } }),
  };
}

function solve(q: Question<ProgressionData>): Answer {
  const d = q.data;
  return { kind: 'choice', id: q.mode === 'hear' ? d.text : (d.numerals[d.blank] as string) };
}

export const progressionGenerator: Generator<ProgressionParams, ProgressionData> = {
  id: 'progression',
  modes: ['read', 'hear'],
  parse: (params) => {
    const parsed = parseWith(progressionParamsSchema, params);
    // Every progression must be readable in some key of its mode.
    for (const text of parsed.progressions) {
      const key: KeyContext = {
        tonic: { letter: 'C', accidental: 0 },
        mode: modeOf(text),
      };
      const p = parseProgression(text, key);
      if (!p.ok) throw new Error(`Progression "${text}": ${p.error}`);
    }
    return parsed;
  },
  generate,
  check,
  solve,
};
