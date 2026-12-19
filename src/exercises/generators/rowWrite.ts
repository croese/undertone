/**
 * Writing a form of a row (book §34.3, M9d): given a row, work out Pₙ, Iₙ, Rₙ or RIₙ, in order. Typed as numbers (read),
 * written on the staff (write) or played one note at a time (play), in any octaves.
 */
import { z } from 'zod';
import { mod, type Pitch, pitchClass, pitchToMidi } from '../../engine/pitch';
import {
  formatForm,
  formId,
  isBackwards,
  isInverted,
  ownForm,
  ROW_KINDS,
  type RowForm,
  rowForm,
} from '../../engine/toneRow';
import { pick, randomInt, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { rowMidis, rowPitches } from '../rows';
import { line, randomPcs } from './pcSetShared';
import { parseWith } from './shared';

const rowWriteParamsSchema = z.strictObject({ kinds: z.array(z.enum(ROW_KINDS)).min(1) });
export type RowWriteParams = z.infer<typeof rowWriteParamsSchema>;

export interface RowWriteData {
  row: number[];
  form: RowForm;
}

const mod12 = (n: number) => mod(n, 12);

function generate(rng: Rng, params: RowWriteParams, mode: Mode): Question<RowWriteData> {
  const row = randomPcs(rng, 12);
  const kind = pick(rng, params.kinds);
  const own = ownForm(row);
  const n = kind === 'P' ? mod12(own.n + 1 + randomInt(rng, 11)) : randomInt(rng, 12);
  const form = { kind, n };
  const name = formatForm(form);
  const verb = { read: 'What is', write: 'Write', play: 'Play', hear: '' }[mode];
  return {
    id: `row-write-${row.join('.')}-${formId(form)}-${mode}`,
    generator: rowWriteGenerator.id,
    mode,
    data: { row, form },
    prompt: {
      text: `${formatForm(own)} is ${row.join(', ')}. ${verb} ${name}${mode === 'read' ? ', in order?' : ', in order, in any octaves.'}`,
      staff: line(rowPitches(row)),
    },
    input:
      mode === 'write'
        ? { kind: 'staff', clef: 'treble', given: [], maxColumns: 12, maxNotesPerColumn: 1 }
        : mode === 'play'
          ? { kind: 'steps', steps: 12, notesPerStep: 1 }
          : { kind: 'numbers', format: 'list', length: 12 },
  };
}

/** The rule as one subtraction or addition, then reading backwards. */
function working({ row, form }: RowWriteData): string {
  const [first = 0] = row;
  const back = isBackwards(form.kind);
  const start = formatForm({ kind: isInverted(form.kind) ? 'I' : 'P', n: form.n });
  const rule = isInverted(form.kind)
    ? `take each number of the row from ${String(first + form.n)} (${String(first)} + ${String(form.n)})`
    : mod12(form.n - first) === 0
      ? 'it’s the row itself'
      : `add ${String(mod12(form.n - first))} to each number of the row`;
  return `For ${start}, ${rule}.${back ? ` Then read it backwards, so that it ends on ${String(form.n)}.` : ''}`;
}

const slips: {
  expected: string;
  given: string;
  text: string | ((f: RowForm, row: number[]) => string);
  of: (f: RowForm, row: number[]) => number[] | null;
}[] = [
  // The two rules that work only for a row starting on 0. First, since by chance they can start on the form's number.
  {
    expected: 'From the first note plus n',
    given: 'From n',
    text: (f, [first = 0]) =>
      `You took each number from ${String(f.n)}, which works only for a row that starts on 0. This one starts on ${String(first)}.`,
    of: (f, row) => {
      if (!isInverted(f.kind)) return null;
      const out = row.map((p) => mod12(f.n - p));
      return isBackwards(f.kind) ? out.reverse() : out;
    },
  },
  {
    expected: 'Adding n minus the first note',
    given: 'Adding n',
    text: (f, [first = 0]) =>
      `You added ${String(f.n)} to each number, which works only for a row that starts on 0. This one starts on ${String(first)}.`,
    of: (f, row) => {
      if (isInverted(f.kind)) return null;
      const out = row.map((p) => mod12(p + f.n));
      return isBackwards(f.kind) ? out.reverse() : out;
    },
  },
  {
    expected: 'Numbering by the last note',
    given: 'By the first note',
    text: 'You started on that number. R and RI are numbered by their last note.',
    of: (f, row) => {
      if (!isBackwards(f.kind)) return null;
      const form = rowForm(row, f);
      return form.map((p) => mod12(p - (form[0] ?? 0) + f.n));
    },
  },
  {
    expected: 'Inverting',
    given: 'Not inverting',
    text: 'You didn’t turn it over.',
    of: (f, row) =>
      isInverted(f.kind) ? rowForm(row, { kind: f.kind === 'I' ? 'P' : 'R', n: f.n }) : null,
  },
  {
    expected: 'Reading backwards',
    given: 'Forwards',
    text: 'You wrote it forwards. Read it backwards.',
    of: (f, row) =>
      isBackwards(f.kind) ? rowForm(row, { kind: f.kind === 'RI' ? 'I' : 'P', n: f.n }) : null,
  },
];

function givenPcs(answer: Answer): { pcs: number[]; pitches: Pitch[] } {
  switch (answer.kind) {
    case 'numbers':
      return { pcs: answer.values, pitches: rowPitches(answer.values.map(mod12)) };
    case 'staff': {
      const pitches = answer.columns.flat();
      return { pcs: pitches.map(pitchClass), pitches };
    }
    case 'steps': {
      const pcs = answer.steps.flat().map(mod12);
      return { pcs, pitches: rowPitches(pcs) };
    }
    default:
      throw new Error(`Writing a row doesn't take ${answer.kind} answers`);
  }
}

function check(q: Question<RowWriteData>, answer: Answer): CheckResult {
  const { row, form } = q.data;
  const want = rowForm(row, form);
  const { pcs, pitches } = givenPcs(answer);
  const correct = pcs.join() === want.join();
  const slip = correct ? undefined : slips.find((s) => s.of(form, row)?.join() === pcs.join());
  const wrongAt = want.findIndex((p, i) => pcs[i] !== p);
  const twice = pcs.find((p, i) => pcs.indexOf(p) < i);
  const name = formatForm(form);
  const notes = line(rowPitches(want), correct ? 'correct' : 'expected');
  const marked: Notation = {
    clef: 'treble',
    columns: pitches.map((pitch, i) => ({
      notes: [{ pitch, mark: pcs[i] === want[i] ? ('correct' as const) : ('wrong' as const) }],
    })),
  };
  const gave = pcs[wrongAt];
  return {
    correct,
    feedback: {
      message: [
        `${correct ? 'Yes: ' : ''}${name} is ${want.join(', ')}.`,
        (typeof slip?.text === 'function' ? slip.text(form, row) : slip?.text) ??
          (correct
            ? ''
            : gave === undefined
              ? `You gave ${String(pcs.length)} of the 12 notes.`
              : `Note ${String(wrongAt + 1)} should be ${String(want[wrongAt])}, not ${String(gave)}.`),
        !correct && !slip && twice !== undefined
          ? `You used ${String(twice)} twice; a row has every note once.`
          : '',
        working(q.data),
      ]
        .filter(Boolean)
        .join(' '),
      answer: notes,
      audio: rowMidis(rowPitches(want)),
      ...(correct || pitches.length === 0 ? {} : { given: marked }),
    },
    ...(slip
      ? { confusion: { topic: 'rowWriting', expected: slip.expected, given: slip.given } }
      : {}),
  };
}

export const rowWriteGenerator: Generator<RowWriteParams, RowWriteData> = {
  id: 'rowWrite',
  modes: ['read', 'write', 'play'],
  parse: (params) => parseWith(rowWriteParamsSchema, params),
  generate,
  check,
  solve: ({ data: { row, form }, mode }) => {
    const pcs = rowForm(row, form);
    if (mode === 'write') return { kind: 'staff', columns: rowPitches(pcs).map((p) => [p]) };
    if (mode === 'play')
      return { kind: 'steps', steps: rowPitches(pcs).map((p) => [pitchToMidi(p)]) };
    return { kind: 'numbers', values: pcs };
  },
};
