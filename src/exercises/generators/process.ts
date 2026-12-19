/**
 * Minimalist processes (book ch. 35, M9d), with random patterns. `ask`:
 * - 'process': three versions of a pattern: are notes added or taken away, is it lengthened, or rotated?
 * - 'shift':   the pattern, then the same pattern started some notes in: how many?
 * Read shows the versions on a staff; hear plays each twice.
 */
import { z } from 'zod';
import type { CpStaffLine } from '../../engine/counterpoint';
import { melodyStaffLine } from '../../engine/melody';
import { formatPitch, parsePitch, type Pitch, pitchToMidi } from '../../engine/pitch';
import {
  PROCESS_KINDS,
  PROCESS_NAMES,
  type ProcessKind,
  processStages,
  rotate,
  rotationsDiffer,
  type Stage,
  stageNotes,
} from '../../engine/process';
import { pick, randomInt, type Rng } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type Notation,
  type NotationMark,
  type Question,
} from '../framework/types';
import { randomPattern, stagesNotation } from '../processes';
import { parseWith } from './shared';

const processParamsSchema = z.strictObject({
  ask: z.enum(['process', 'shift']),
  kinds: z
    .array(z.enum(PROCESS_KINDS))
    .min(2)
    .default([...PROCESS_KINDS]),
  /** Notes in the pattern. */
  size: z.number().int().min(4).max(8).default(5),
  /** Let notes come back within the pattern. */
  repeats: z.boolean().default(false),
});
export type ProcessParams = z.infer<typeof processParamsSchema>;

export interface ProcessData {
  ask: 'process' | 'shift';
  pattern: string[];
  kind: ProcessKind;
  kinds: ProcessKind[];
  /** How many notes in the second version starts ('shift'). */
  shift: number;
}

const SECONDS = 0.2;
const pitchesOf = (d: ProcessData): Pitch[] => d.pattern.map(parsePitch);

/** Three versions, enough to hear the rule. */
function versions(d: ProcessData): Stage[] {
  const size = d.pattern.length;
  if (d.ask === 'shift')
    return [0, d.shift].map((k) => processStages('rotation', size)[k] as Stage);
  if (d.kind === 'lengthening') return processStages(d.kind, size, { lengths: [1, 2, 4] });
  return processStages(d.kind, size, { from: size - 2 }).slice(0, 3);
}

function sound(d: ProcessData) {
  return stageNotes(pitchesOf(d).map(pitchToMidi), versions(d), {
    repeats: 2,
    // Lengthening starts from notes half as long, so its last version isn't endless.
    secondsPerStep: d.kind === 'lengthening' ? SECONDS * 0.7 : SECONDS,
  });
}

/** The shift: one staff a version, lined up step by step. */
function parts(d: ProcessData, names: [string, string], marks: NotationMark[] = []): CpStaffLine[] {
  const notes = pitchesOf(d).map((pitch) => ({
    pitch,
    duration: { value: '8' as const, dots: 0 as const },
  }));
  return [
    melodyStaffLine(names[0], 'treble', notes),
    melodyStaffLine(names[1], 'treble', rotate(notes, d.shift), marks),
  ];
}

function notation(d: ProcessData, mark?: NotationMark): Notation {
  return d.ask === 'process'
    ? stagesNotation(pitchesOf(d), versions(d), mark)
    : {
        clef: 'treble',
        columns: [],
        lines: parts(d, ['Pattern', 'Later'], mark ? [mark] : []),
      };
}

function generate(rng: Rng, params: ProcessParams, mode: Mode): Question<ProcessData> {
  let pattern = randomPattern(rng, params.size, params.repeats);
  while (!rotationsDiffer(pattern.map(pitchToMidi)))
    pattern = randomPattern(rng, params.size, params.repeats);
  const data: ProcessData = {
    ask: params.ask,
    pattern: pattern.map(formatPitch),
    kind: params.ask === 'shift' ? 'rotation' : pick(rng, params.kinds),
    kinds: PROCESS_KINDS.filter((k) => params.kinds.includes(k)),
    shift: 1 + randomInt(rng, params.size - 1),
  };
  const shift = params.ask === 'shift';
  return {
    id: `process-${params.ask}-${data.pattern.join('.')}-${shift ? String(data.shift) : data.kind}-${mode}`,
    generator: processGenerator.id,
    mode,
    data,
    prompt: {
      text: shift
        ? `${mode === 'hear' ? 'A pattern, twice, then the same pattern started further in, twice.' : 'A pattern, and the same pattern started further in.'} How many notes ahead does it start?`
        : `Three versions of a pattern${mode === 'hear' ? ', each played twice' : ''}. What is the process?`,
      ...(mode === 'read' ? { staff: notation(data) } : {}),
      timed: { notes: sound(data).notes },
    },
    input: {
      kind: 'choice',
      options: shift
        ? Array.from({ length: params.size - 1 }, (_, i) => ({
            id: String(i + 1),
            label: String(i + 1),
          }))
        : data.kinds.map((k) => ({ id: k, label: PROCESS_NAMES[k] })),
    },
  };
}

const letter = (p: string) => p.replace(/\d/, '');

/** Note names for the text: just the letter, or "low E" and "high E" when the pattern has both. */
function nameIn(pattern: readonly string[], p: string): string {
  const other = pattern.find((x) => letter(x) === letter(p) && x !== p);
  if (!other) return letter(p);
  return `${pitchToMidi(parsePitch(p)) > pitchToMidi(parsePitch(other)) ? 'high' : 'low'} ${letter(p)}`;
}

function explainProcess(d: ProcessData): string {
  const sizes = versions(d).map((s) => s.notes.length);
  const names = d.pattern.map((p) => nameIn(d.pattern, p));
  const last = names[names.length - 1] ?? '';
  switch (d.kind) {
    case 'additive':
      return `The versions have ${sizes.join(', then ')} notes: each adds one at the end, the last time ${last}.`;
    case 'subtractive':
      return `The versions have ${sizes.join(', then ')} notes: each loses its last, first ${last}.`;
    case 'lengthening':
      return 'The same notes in the same order every time, each lasting twice as long as before.';
    case 'rotation':
      return `Always the same ${String(names.length)} notes in the same circle, but each version starts one later: on ${names.slice(0, 3).join(', then ')}. Nothing is added, dropped or slowed down.`;
  }
}

const count = (n: number) => `${String(n)} ${n === 1 ? 'note' : 'notes'}`;

function explainShift(d: ProcessData, said?: number): string {
  const size = d.pattern.length;
  const later = rotate(d.pattern, d.shift).map((p) => nameIn(d.pattern, p));
  const back = said !== undefined && said === size - d.shift;
  const start = d.pattern[d.shift] ?? '';
  const name = later[0] ?? '';
  const again = d.pattern.filter((p) => p === start).length > 1;
  const other = d.pattern.find((p) => letter(p) === letter(start) && p !== start);
  return [
    back ? `You counted back round to the start: that’s ${count(said)}.` : '',
    `It starts ${later.slice(0, 3).join(', ')}, which is note ${String(d.shift + 1)} of the pattern onwards.`,
    again
      ? `${name.charAt(0).toUpperCase()}${name.slice(1)} comes more than once, so check the notes after it too.`
      : other
        ? `The pattern has a ${nameIn(d.pattern, other)} too, so check which one it starts on.`
        : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function check(q: Question<ProcessData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Processes don't take ${answer.kind} answers`);
  const d = q.data;
  const shift = d.ask === 'shift';
  const correct = answer.id === (shift ? String(d.shift) : d.kind);
  const said = Number(answer.id);
  const right = shift ? `${count(d.shift)} ahead` : PROCESS_NAMES[d.kind].toLowerCase();
  const { notes, spans, steps } = sound(d);
  const secondsPerBeat = d.kind === 'lengthening' ? SECONDS * 0.7 : SECONDS;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes' : 'It’s'}${correct ? ': ' : ' '}${right}. ${shift ? explainShift(d, correct ? undefined : said) : explainProcess(d)}`,
      answer: notation(d, correct ? 'correct' : 'expected'),
      audio: [],
      timed: { notes },
      timeline: {
        rows: [{ name: 'Version', spans }],
        length: steps,
        beatsPerBar: 4,
        secondsPerBeat,
      },
    },
    ...(correct
      ? {}
      : {
          confusion: shift
            ? { topic: 'phaseShift', expected: count(d.shift), given: count(said) }
            : {
                topic: 'process',
                expected: PROCESS_NAMES[d.kind],
                given: PROCESS_NAMES[answer.id as ProcessKind],
              },
        }),
  };
}

const byName = (name: string) => PROCESS_KINDS.find((k) => PROCESS_NAMES[k] === name);

export const processGenerator: Generator<ProcessParams, ProcessData> = {
  id: 'process',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(processParamsSchema, params),
  generate,
  check,
  solve: ({ data: d }) => ({
    kind: 'choice',
    id: d.ask === 'shift' ? String(d.shift) : d.kind,
  }),
  focus: (params, c) => {
    if (c.topic !== 'process') return null;
    const pair = confusedPair(byName(c.expected), byName(c.given));
    return pair ? { ...params, kinds: pair } : null;
  },
};
