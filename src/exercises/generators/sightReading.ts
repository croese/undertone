/**
 * Sight-reading (PLAN §9 M2): a short notated pattern appears and you play it, left to right. Difficulty
 * grows by tier: single notes → short melodies (steps, then leaps, then key signatures) → chords.
 * Pitch only; rhythm arrives with M5. Checked by sound (PLAN §5 strategy 1), shown with the written spelling.
 */
import { z } from 'zod';
import { formatKey, type KeyContext, keyFromSignature, keySignature } from '../../engine/key';
import { CLEFS, type Clef, LEDGER_LIMIT, pitchAtPosition } from '../../engine/notation';
import { formatPitch, formatPitchName, type Pitch, pitchToMidi } from '../../engine/pitch';
import { pick, randomInt, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { parseWith, spellLike, withOctaveHint } from './shared';

export const sightReadingParamsSchema = z
  .strictObject({
    clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
    /** Fewest and most steps (notes or chords) per pattern. */
    length: z.tuple([z.number().int().min(1), z.number().int().min(1)]).default([1, 1]),
    /** 1 = single notes, 2 = two-note intervals, 3 = triads (stacked in thirds). */
    chordSize: z.number().int().min(1).max(3).default(1),
    /** Largest move between steps, in lines and spaces. */
    maxLeap: z.number().int().min(1).max(7).default(2),
    /** Largest key signature (0 = C major only). */
    maxKeyAccidentals: z.number().int().min(0).max(7).default(0),
    ledgerLines: z.number().int().min(0).max(LEDGER_LIMIT).default(0),
  })
  .refine((p) => p.length[0] <= p.length[1], 'length: the first number is the minimum');

export type SightReadingParams = z.infer<typeof sightReadingParamsSchema>;

export interface SightReadingData {
  clef: Clef;
  key: KeyContext;
  /** Each step: one note or a chord, low to high. */
  steps: Pitch[][];
}

function generate(rng: Rng, params: SightReadingParams, mode: Mode): Question<SightReadingData> {
  const clef = pick(rng, params.clefs);
  const count = randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals;
  const k = keyFromSignature(count, 'major');
  const reach = 4 + 2 * params.ledgerLines;
  const span = 2 * (params.chordSize - 1);
  const low = -reach;
  const high = reach - span;
  const length = params.length[0] + randomInt(rng, params.length[1] - params.length[0] + 1);
  let position = low + randomInt(rng, high - low + 1);
  const steps: Pitch[][] = [];
  for (let i = 0; i < length; i++) {
    if (i > 0) {
      // Mostly stepwise, with the occasional leap; bounce off the edges of the range.
      const size = rng.next() < 0.6 ? 1 : 1 + randomInt(rng, params.maxLeap);
      const dir = rng.next() < 0.5 ? -1 : 1;
      let next = position + dir * size;
      if (next < low || next > high) next = position - dir * size;
      position = Math.min(high, Math.max(low, next));
    }
    steps.push(
      Array.from({ length: params.chordSize }, (_, j) =>
        pitchAtPosition(position + 2 * j, clef, k),
      ),
    );
  }
  const data: SightReadingData = { clef, key: k, steps };
  const what =
    length === 1
      ? params.chordSize === 1
        ? 'Play this note.'
        : 'Play this chord.'
      : `Play these ${length} ${params.chordSize === 1 ? 'notes' : 'chords'}, left to right.`;
  return {
    id: `${steps.map((s) => s.map(formatPitch).join('+')).join(' ')}-${clef}`,
    generator: sightReadingGenerator.id,
    mode,
    prompt: { text: what, staff: notation(data) },
    input: { kind: 'steps', steps: length, notesPerStep: params.chordSize },
    data,
  };
}

function notation(d: SightReadingData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: d.steps.map((s) => ({ notes: s.map((pitch) => ({ pitch, mark })) })),
  };
}

function sameSound(a: readonly number[], b: readonly number[]): boolean {
  const x = [...new Set(a)].sort((m, n) => m - n);
  const y = [...new Set(b)].sort((m, n) => m - n);
  return x.length === y.length && x.every((m, i) => m === y[i]);
}

function names(ps: readonly Pitch[]): string {
  return ps.map(formatPitch).join(' ');
}

function check(q: Question<SightReadingData>, answer: Answer): CheckResult {
  if (answer.kind !== 'steps') {
    throw new Error(`Sight-reading questions don't take ${answer.kind} answers`);
  }
  const sorted = (s: readonly number[]) => [...new Set(s)].sort((a, b) => a - b);
  return withOctaveHint(
    checkSteps(q.data, answer.steps),
    q.data.steps.flatMap((s) => sorted(s.map(pitchToMidi))),
    answer.steps.flatMap(sorted),
  );
}

function checkSteps(d: SightReadingData, steps: readonly number[][]): CheckResult {
  const expectedMidis = d.steps.map((s) => s.map(pitchToMidi));
  const played = steps.map((s, i) =>
    [...new Set(s)].sort((a, b) => a - b).map((m) => spellLike(m, d.steps[i] ?? d.steps.flat())),
  );
  const given: Notation = {
    clef: d.clef,
    keySignature: d.key,
    columns: played.map((s, i) => ({
      notes: s.map((pitch) => ({
        pitch,
        mark: expectedMidis[i]?.includes(pitchToMidi(pitch))
          ? ('correct' as const)
          : ('wrong' as const),
      })),
    })),
  };
  const audio = expectedMidis;
  const base = { answer: notation(d), given, audio };
  const n = d.steps.length;
  const bad = expectedMidis.findIndex((e, i) => !steps[i] || !sameSound(e, steps[i] ?? []));
  if (bad === -1 && steps.length === n) {
    return {
      correct: true,
      feedback: {
        ...base,
        answer: notation(d, 'correct'),
        message: n === 1 ? `Yes: ${names(d.steps[0] ?? [])}.` : `Yes: all ${n} right.`,
      },
    };
  }
  if (bad === -1 || bad >= steps.length) {
    return {
      correct: false,
      feedback: {
        ...base,
        message: `There ${n === 1 ? 'is 1 step' : `are ${n} steps`}; you played ${steps.length}.`,
      },
    };
  }
  const want = d.steps[bad] ?? [];
  const got = played[bad] ?? [];
  const where = n === 1 ? '' : `Step ${bad + 1}: `;
  const message = `${where}${n === 1 ? 'You' : 'you'} played ${names(got) || 'nothing'}; written is ${names(want)}.${keyHint(d, want, got)}`;
  const single = want.length === 1 && got.length === 1;
  return {
    correct: false,
    feedback: { ...base, message },
    ...(single
      ? {
          confusion: {
            topic: `note:${d.clef}`,
            expected: formatPitch(want[0] as Pitch),
            given: formatPitch(got[0] as Pitch),
          },
        }
      : {}),
  };
}

/** If a wrong note is the natural of a note the key signature alters, say so. */
function keyHint(d: SightReadingData, want: readonly Pitch[], got: readonly Pitch[]): string {
  const missed = want.find(
    (w) =>
      w.accidental !== 0 &&
      !got.some((g) => pitchToMidi(g) === pitchToMidi(w)) &&
      got.some((g) => pitchToMidi(g) === pitchToMidi(w) - w.accidental),
  );
  if (!missed) return '';
  const sig = keySignature(d.key).accidentals.map(formatPitchName).join(' ');
  return ` Remember the key signature (${formatKey(d.key)}: ${sig}): every ${missed.letter} is ${formatPitchName(missed)}.`;
}

function solve(q: Question<SightReadingData>): Answer {
  return { kind: 'steps', steps: q.data.steps.map((s) => s.map(pitchToMidi)) };
}

export const sightReadingGenerator: Generator<SightReadingParams, SightReadingData> = {
  id: 'sightReading',
  modes: ['play'],
  parse: (params) => parseWith(sightReadingParamsSchema, params),
  generate,
  check,
  solve,
};
