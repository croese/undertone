/**
 * Naming a form of a row (book §34.2, M9d). `ask`:
 * - 'kind': is it P, I, R or RI? Read (both on the staff) or heard (one after the other);
 * - 'form': with its number too. Read only: without perfect pitch a number can't be heard, so by ear it's the kind.
 */
import { z } from 'zod';
import { mod, type Pitch } from '../../engine/pitch';
import {
  formatForm,
  formId,
  isBackwards,
  isInverted,
  ownForm,
  ROW_KIND_NAMES,
  ROW_KINDS,
  type RowForm,
  rowForm,
  type RowKind,
  rowSteps,
} from '../../engine/toneRow';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type Notation,
  type Question,
} from '../framework/types';
import { rowLine, rowMelody, rowMidis, rowPitches } from '../rows';
import { randomPcs } from './pcSetShared';
import { parseWith } from './shared';

const rowFormParamsSchema = z.strictObject({
  ask: z.enum(['kind', 'form']),
  /** Notes in the series: 12 for a whole row. */
  length: z.number().int().min(4).max(12).default(12),
  kinds: z
    .array(z.enum(ROW_KINDS))
    .min(2)
    .default([...ROW_KINDS]),
});
export type RowFormParams = z.infer<typeof rowFormParamsSchema>;

export interface RowFormData {
  ask: 'kind' | 'form';
  row: number[];
  form: RowForm;
  kinds: RowKind[];
  /** As melodies, whose shape the forms keep or turn over; otherwise every note is put between C4 and B4. */
  melodic: boolean;
}

const mod12 = (n: number) => mod(n, 12);

/** A random series whose four kinds of form can't be confused: each set of notes has one name. */
function randomRow(rng: Rng, length: number): number[] {
  for (;;) {
    const row = randomPcs(rng, length);
    const steps = rowSteps(row);
    const turned = steps.map((s) => mod12(-s));
    const shapes = [steps, turned, [...turned].reverse(), [...steps].reverse()].map((s) =>
      s.join(),
    );
    if (new Set(shapes).size === 4 && rowMelody(row, ownForm(row))) return row;
  }
}

function pitchesOf(d: RowFormData, form: RowForm): Pitch[] {
  return (d.melodic && rowMelody(d.row, form)) || rowPitches(rowForm(d.row, form));
}

const noun = (d: RowFormData) => (d.row.length === 12 ? 'row' : 'series');

function notation(d: RowFormData, name: string): Notation {
  return {
    clef: 'treble',
    columns: [],
    lines: [
      rowLine(formatForm(ownForm(d.row)), pitchesOf(d, ownForm(d.row)), { numbers: true }),
      rowLine(name, pitchesOf(d, d.form), { numbers: true }),
    ],
  };
}

/** The row, a rest, then the form. */
const sound = (d: RowFormData) => [
  ...rowMidis(pitchesOf(d, ownForm(d.row))),
  [],
  ...rowMidis(pitchesOf(d, d.form)),
];

/** Wrong names worth offering: the other kinds, and the number read off the wrong end. */
function optionsFor(rng: Rng, d: RowFormData): RowForm[] {
  const notes = rowForm(d.row, d.form);
  const ends = [notes[0] ?? 0, notes.at(-1) ?? 0];
  const tempting = ROW_KINDS.filter((k) => d.kinds.includes(k))
    .flatMap((kind) => ends.map((n) => ({ kind, n })))
    .filter((f) => formId(f) !== formId(d.form));
  const [wrongEnd] = tempting.filter((f) => f.kind === d.form.kind);
  const rest = shuffle(
    rng,
    tempting.filter((f) => f !== wrongEnd),
  );
  return shuffle(rng, [d.form, ...(wrongEnd ? [wrongEnd] : []), ...rest].slice(0, 5));
}

function generate(rng: Rng, params: RowFormParams, mode: Mode): Question<RowFormData> {
  const ask = mode === 'hear' ? 'kind' : params.ask;
  const row = randomRow(rng, params.length);
  const kind = pick(rng, params.kinds);
  const own = ownForm(row);
  // P on its own first note would be the row itself.
  const n = kind === 'P' ? mod12(own.n + 1 + randomInt(rng, 11)) : randomInt(rng, 12);
  const data: RowFormData = {
    ask,
    row,
    form: { kind, n },
    kinds: ROW_KINDS.filter((k) => params.kinds.includes(k)),
    melodic: mode === 'hear' || params.length < 12,
  };
  const what = noun(data);
  const name = formatForm(own);
  return {
    id: `row-${ask}-${row.join('.')}-${formId(data.form)}-${mode}`,
    generator: rowFormGenerator.id,
    mode,
    data,
    prompt:
      mode === 'hear'
        ? {
            text: `A ${what === 'row' ? 'row' : `series of ${String(params.length)} notes`}, then one of its forms. Which form is it?`,
            audio: sound(data),
          }
        : {
            text:
              ask === 'kind'
                ? `${name} is the ${what}. Which kind of form is under it?`
                : `${name} is the ${what}. Which form is under it?`,
            staff: notation(data, '?'),
          },
    input: {
      kind: 'choice',
      options:
        ask === 'kind'
          ? data.kinds.map((k) => ({
              id: k,
              label: `${ROW_KIND_NAMES[k]} (${k})`,
              longLabel: ROW_KIND_NAMES[k],
            }))
          : optionsFor(rng, data).map((f) => ({
              id: formId(f),
              label: formatForm(f),
              longLabel: `${f.kind} ${String(f.n)}`,
            })),
    },
  };
}

const OPENING = 3;

/** What the notes show: the opening steps against the row's, or the notes read backwards. */
function explain(d: RowFormData): string {
  const { form, row } = d;
  const notes = rowForm(row, form);
  const steps = (r: readonly number[]) => rowSteps(r).slice(0, OPENING).join(', ');
  const name = formatForm(form);
  if (!isBackwards(form.kind)) {
    const same = `Half steps up from note to note, the ${noun(d)} starts ${steps(row)} and this starts ${steps(notes)}`;
    return isInverted(form.kind)
      ? `${same}: each is 12 minus the ${noun(d)}’s, so it’s turned over. It starts on ${String(form.n)}, so it’s ${name}.`
      : `${same}: the same steps. It starts on ${String(form.n)}, so it’s ${name}.`;
  }
  const back = [...notes].reverse();
  const twin: RowForm = { kind: isInverted(form.kind) ? 'I' : 'P', n: form.n };
  return `Read it backwards: ${back.slice(0, OPENING + 1).join(', ')}… Those steps, ${steps(back)}, are ${
    isInverted(form.kind)
      ? `12 minus the ${noun(d)}’s ${steps(row)}`
      : `the ${noun(d)}’s own opening`
  }, so that’s ${formatForm(twin)}, and this is ${name}, numbered by its last note.`;
}

/** The shape, for questions by ear. */
const BY_EAR: Record<RowKind, string> = {
  P: 'The same tune, only higher or lower.',
  I: 'The same tune upside down: where it rose, this falls.',
  R: 'The same tune backwards: it ends with the notes it began with.',
  RI: 'Backwards and upside down.',
};

function check(q: Question<RowFormData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Row forms don't take ${answer.kind} answers`);
  const d = q.data;
  const [, saidKind = '', saidN = ''] = /^(RI|[PIR])(\d*)$/.exec(answer.id) ?? [];
  const kind = saidKind as RowKind;
  const right = d.ask === 'kind' ? d.form.kind : formId(d.form);
  const correct = answer.id === right;
  const name = d.ask === 'kind' ? ROW_KIND_NAMES[d.form.kind].toLowerCase() : formatForm(d.form);
  const wrongNumber = !correct && kind === d.form.kind;
  return {
    correct,
    feedback: {
      message: [
        correct ? `Yes: ${name}.` : `It’s ${d.ask === 'kind' ? 'the ' : ''}${name}.`,
        q.mode === 'hear' ? BY_EAR[d.form.kind] : '',
        wrongNumber
          ? `${saidN} is its ${isBackwards(kind) ? 'first' : 'last'} note; ${kind} is numbered by the ${isBackwards(kind) ? 'last' : 'first'}.`
          : '',
        explain(d),
      ]
        .filter(Boolean)
        .join(' '),
      answer: notation(d, formatForm(d.form)),
      audio: sound(d),
    },
    ...(correct
      ? {}
      : {
          confusion: wrongNumber
            ? {
                topic: 'rowNumber',
                expected: `${kind} by its ${isBackwards(kind) ? 'last' : 'first'} note`,
                given: `By its ${isBackwards(kind) ? 'first' : 'last'} note`,
              }
            : {
                topic: 'rowForm',
                expected: ROW_KIND_NAMES[d.form.kind],
                given: ROW_KIND_NAMES[kind],
              },
        }),
  };
}

const byName = (name: string) => ROW_KINDS.find((k) => ROW_KIND_NAMES[k] === name);

export const rowFormGenerator: Generator<RowFormParams, RowFormData> = {
  id: 'rowForm',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(rowFormParamsSchema, params),
  generate,
  check,
  solve: ({ data: d }) => ({
    kind: 'choice',
    id: d.ask === 'kind' ? d.form.kind : formId(d.form),
  }),
  focus: (params, c) => {
    if (c.topic !== 'rowForm') return null;
    const pair = confusedPair(byName(c.expected), byName(c.given));
    return pair ? { ...params, kinds: pair } : null;
  },
};
