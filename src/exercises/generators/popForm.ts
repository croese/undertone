/**
 * Form in popular music (book ch. 12, M8b; DECISIONS "M8b decisions"), with `engine/popForm.ts` as the judge.
 * Questions are about original sketches (`exercises/popSketch.ts`) in a random major key:
 * - form:        the whole sketch → which form? Read: a timeline of numbered sections and their chords. Hear: it
 *                plays, the sections numbered on a timeline that follows it.
 * - type:        a verse–chorus song, sections named → simple (verse and chorus share their chords) or
 *                contrasting? Read: with the chords; hear: without.
 * - openClosed:  one section → open or closed (book §12.5)? Read: its chords; hear: it plays.
 *
 * With the sections numbered, a simple verse–chorus song looks like one section four times, so read questions
 * never ask for it; by ear the melodies tell verse and chorus apart.
 */
import { z } from 'zod';
import { formatKey, keyFromSignature } from '../../engine/key';
import {
  explainOpenClosed,
  explainPopForm,
  isClosed,
  POP_FORM_NAMES,
  POP_FORMS,
  type PopForm,
} from '../../engine/popForm';
import { pick, randomInt, type Rng } from '../framework/rng';
import {
  confusedPair,
  type Answer,
  type CheckResult,
  type Generator,
  type Mode,
  type Notation,
  type Question,
} from '../framework/types';
import { buildSketch, SKETCHES, type Sketch, sketchSound, sketchTimeline } from '../popSketch';
import { parseWith } from './shared';

const KINDS = ['form', 'type', 'openClosed'] as const;
type Kind = (typeof KINDS)[number];

const popFormParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1).default(['form']),
  /** The forms a form question chooses from. */
  forms: z
    .array(z.enum(POP_FORMS))
    .min(2)
    .default(['verseChorusContrasting', 'aaba', 'abac', 'twelveBarBlues']),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type PopFormParams = z.infer<typeof popFormParamsSchema>;

export interface PopFormData {
  kind: Kind;
  /** The key (+ sharps, − flats), major. */
  signature: number;
  /** Section ids, as `buildSketch` reads them. */
  sketch: string;
  /** openClosed: the section asked about. */
  section?: number;
}

const sketchOf = (d: PopFormData): Sketch =>
  buildSketch(d.sketch, keyFromSignature(d.signature, 'major'));

const OPEN_CLOSED = [
  { id: 'open', label: 'Open' },
  { id: 'closed', label: 'Closed' },
];

function answerOf(d: PopFormData): string {
  const sketch = sketchOf(d);
  if (d.kind === 'openClosed')
    return isClosed(sketch.sections[d.section ?? 0] ?? { bars: [] }, sketch.key)
      ? 'closed'
      : 'open';
  return sketch.form ?? '';
}

/** Read questions can't ask for a simple verse–chorus song: numbered, its sections all look alike. */
const askable = (forms: readonly PopForm[], mode: Mode) =>
  mode === 'read' ? forms.filter((f) => f !== 'verseChorusSimple') : forms;

function generate(rng: Rng, params: PopFormParams, mode: Mode): Question<PopFormData> {
  const kind = pick(rng, params.kinds);
  const signature =
    params.maxKeyAccidentals > 0
      ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
      : 0;
  if (kind === 'form') {
    const forms = askable(params.forms, mode);
    const form = pick<PopForm>(rng, forms.length > 0 ? forms : ['aaba', 'abac']);
    return question({ kind, signature, sketch: pick(rng, SKETCHES[form]) }, mode, params);
  }
  if (kind === 'type') {
    const form = pick(rng, ['verseChorusSimple', 'verseChorusContrasting'] as const);
    return question({ kind, signature, sketch: pick(rng, SKETCHES[form]) }, mode, params);
  }
  // Open or closed: any section but a blues chorus (always closed).
  const form = pick(rng, ['verseChorusSimple', 'verseChorusContrasting', 'aaba', 'abac'] as const);
  const sketch = pick(rng, SKETCHES[form]);
  const built = buildSketch(sketch, keyFromSignature(signature, 'major'));
  return question(
    { kind, signature, sketch, section: randomInt(rng, built.sections.length) },
    mode,
    params,
  );
}

const noStaff = (sketch: Sketch): Notation => ({
  clef: 'treble',
  keySignature: sketch.key,
  columns: [],
});

function question(data: PopFormData, mode: Mode, params: PopFormParams): Question<PopFormData> {
  const sketch = sketchOf(data);
  const id = `pop-${data.kind}-${String(data.signature)}-${data.sketch}-${String(data.section ?? '')}-${mode}`;
  const base = { id, generator: popFormGenerator.id, mode, data };
  const key = formatKey(sketch.key);
  if (data.kind === 'openClosed') {
    const i = data.section ?? 0;
    const s = sketch.sections[i];
    return {
      ...base,
      prompt: {
        text:
          mode === 'hear'
            ? `Listen to this section (the ${s?.name ?? ''}). Is it open or closed?`
            : `In ${key}, is this section (the ${s?.name ?? ''}) open or closed?`,
        timed: { notes: sketchSound(sketch, [i]) },
        timeline: sketchTimeline(sketch, { only: [i], chords: mode === 'read', openClosed: false }),
      },
      input: { kind: 'choice', options: OPEN_CLOSED },
    };
  }
  if (data.kind === 'type') {
    return {
      ...base,
      prompt: {
        text:
          mode === 'hear'
            ? 'A verse–chorus song. Is it a simple or a contrasting verse–chorus form?'
            : `A verse–chorus song in ${key}. Is it a simple or a contrasting verse–chorus form?`,
        timed: { notes: sketchSound(sketch) },
        timeline: sketchTimeline(sketch, { chords: mode === 'read', openClosed: false }),
      },
      input: {
        kind: 'choice',
        options: (['verseChorusSimple', 'verseChorusContrasting'] as const).map((f) => ({
          id: f,
          label: POP_FORM_NAMES[f],
        })),
      },
    };
  }
  const answer = answerOf(data) as PopForm;
  const forms = askable(params.forms, mode);
  const options = POP_FORMS.filter((f) => forms.includes(f) || f === answer).map((f) => ({
    id: f,
    label: POP_FORM_NAMES[f],
  }));
  return {
    ...base,
    prompt: {
      text:
        mode === 'hear'
          ? 'Listen to the whole song. Which form is it?'
          : `A song in ${key}, its sections numbered, with their chords. Which form is it?`,
      timed: { notes: sketchSound(sketch) },
      timeline: sketchTimeline(sketch, {
        names: false,
        chords: mode === 'read',
        openClosed: false,
      }),
    },
    input: { kind: 'choice', options },
  };
}

const optionName = (id: string) =>
  OPEN_CLOSED.find((o) => o.id === id)?.label ?? POP_FORM_NAMES[id as PopForm];

function check(q: Question<PopFormData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Forms don't take ${answer.kind} here`);
  const d = q.data;
  const sketch = sketchOf(d);
  const expected = answerOf(d);
  const correct = answer.id === expected;
  const i = d.section ?? 0;
  const section = sketch.sections[i];
  const message =
    d.kind === 'openClosed' && section
      ? explainOpenClosed(section, sketch.key)
      : explainPopForm(sketch.sections);
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${message}`,
      answer: noStaff(sketch),
      audio: [],
      timed: { notes: d.kind === 'openClosed' ? sketchSound(sketch, [i]) : sketchSound(sketch) },
      timeline: sketchTimeline(sketch, d.kind === 'openClosed' ? { only: [i] } : {}),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: d.kind === 'openClosed' ? 'openClosed' : 'popForm',
            expected: optionName(expected),
            given: optionName(answer.id),
          },
        }),
  };
}

export const popFormGenerator: Generator<PopFormParams, PopFormData> = {
  id: 'popForm',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(popFormParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: answerOf(q.data) }),
  focus: (params, c) => {
    if (c.topic !== 'popForm') return null;
    const form = (label: string) => POP_FORMS.find((f) => POP_FORM_NAMES[f] === label);
    const pair = confusedPair(form(c.expected), form(c.given));
    if (!pair) return null;
    // Simple vs contrasting is the "type" question.
    if (pair.includes('verseChorusSimple')) return { ...params, kinds: ['type'] };
    return { ...params, kinds: ['form'], forms: pair };
  },
};
