/**
 * Binary and ternary forms (book ch. 24, M8d; DECISIONS "M8d decisions"), with `engine/form.ts` as the judge. One
 * property of an original piece at a time:
 * - type:        simple, balanced or rounded binary, or ternary?
 * - continuity:  a binary piece: sectional or continuous (§24.2)?
 * - principle:   a binary piece: does it follow the binary principle (§24.6)?
 * Read: the piece on a staff with numerals (each new key named where it starts), no cadences; hear: it plays,
 * repeats included, on a timeline that follows it. Asked its type, the piece is written out as played, its phrases
 * numbered 1–8 (every piece has eight as played, binary or ternary), with no sections or repeat signs, so its
 * shape gives nothing away. Asked about a binary piece's sections, they're numbered, with repeat signs.
 *
 * Pieces are built from the phrase openings and endings of `content/phrases.ts` (`exercises/forms.ts`) in a random
 * major key: a random choice for the form asked, kept when the engine reads it as that form and it has no
 * part-writing or range problems. So the answer is known by construction and checked by the classifier.
 */
import { z } from 'zod';
import { PHRASE_ENDINGS, PHRASE_OPENINGS } from '../../content/phrases';
import {
  classifySmallForm,
  continuity,
  explainBinaryPrinciple,
  explainContinuity,
  explainSmallForm,
  followsBinaryPrinciple,
  SMALL_FORM_NAMES,
  SMALL_FORMS,
  type SmallForm,
  smallFormName,
} from '../../engine/form';
import { formatKey, keyFromSignature } from '../../engine/key';
import type { Cadence } from '../../engine/phrase';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import {
  confusedPair,
  type Answer,
  type CheckResult,
  type Generator,
  type Mode,
  type Notation,
  type Question,
} from '../framework/types';
import {
  buildForm,
  type FormPieceBuilt,
  formLines,
  type FormLineOptions,
  formProblems,
  formSections,
  formSound,
  formTimeline,
  playedPiece,
} from '../forms';
import { PHRASE_BARS } from '../phrases';
import { parseWith } from './shared';

const KINDS = ['type', 'continuity', 'principle'] as const;
type Kind = (typeof KINDS)[number];

const smallFormParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1).default(['type']),
  /** The forms a type question chooses from. */
  forms: z
    .array(z.enum(SMALL_FORMS))
    .min(2)
    .default([...SMALL_FORMS]),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type SmallFormParams = z.infer<typeof smallFormParamsSchema>;

export interface SmallFormData {
  kind: Kind;
  /** The key (+ sharps, − flats), major. */
  signature: number;
  /** The piece, as `exercises/forms.ts` reads it. */
  piece: string;
}

const pieceOf = (d: SmallFormData) => buildForm(d.piece, keyFromSignature(d.signature, 'major'));

const OPENINGS = PHRASE_OPENINGS.map((o) => o.id);
const endings = (...cadences: Cadence[]) =>
  PHRASE_ENDINGS.filter((e) => cadences.includes(e.cadence)).map((e) => e.id);

/** How a binary piece's first half ends: in the tonic (closed), in the dominant, or on a half cadence. */
type FirstEnd = 'tonic' | 'dominant' | 'half';

/** A random piece in `form` (binary: two reprises of two phrases; ternary: A B A, two phrases each). */
export function randomSmallForm(rng: Rng, form: SmallForm, end: FirstEnd): string {
  const [o1 = '', oB = '', oX = '', oC = ''] = shuffle(rng, OPENINGS);
  const o2 = pick(rng, [o1, oX]);
  const half1 = pick(rng, endings('hc'));
  const close = pick(rng, endings('pac', 'iac'));
  if (form === 'ternary') {
    const k = pick(rng, ['IV', 'V', 'vi']);
    const a = `${o1}/${half1} ${o2}/${pick(rng, endings('pac'))}`;
    const b = `${oB}@${k}/${pick(rng, endings('hc'))} ${pick(rng, [oB, oC])}@${k}/${close}`;
    // Eight phrases as played, as many as a two-reprise binary: A or B repeated, never both (PR 23 review).
    const repeatA = randomInt(rng, 2) === 0;
    return `A${repeatA ? '::' : ':'} ${a} | B${repeatA ? ':' : '::'} ${b} | A: ${a}`;
  }
  const end1 =
    end === 'half' ? pick(rng, endings('hc')) : end === 'dominant' ? `${close}@V` : close;
  const away = end === 'dominant' ? '@V' : '';
  const last =
    form === 'roundedBinary'
      ? `${o1}/${pick(rng, endings('pac'))}`
      : form === 'balancedBinary'
        ? `${oX}/${close}`
        : // A new opening: neither the first phrase's nor the second's (PR 23 review).
          `${oC}/${pick(
            rng,
            endings('pac').filter((e) => e !== close),
          )}`;
  return `A:: ${o1}/${half1} ${o2}/${end1} | B:: ${oB}${away}/${pick(rng, endings('hc'))}${away ? '@I' : ''} ${last}`;
}

const BINARY: readonly SmallForm[] = ['simpleBinary', 'balancedBinary', 'roundedBinary'];

/** What a piece is asked to be: its form, and how its first half ends. */
function target(rng: Rng, kind: Kind, params: SmallFormParams): [SmallForm, FirstEnd] {
  if (kind === 'type') {
    const form = pick(rng, params.forms);
    // A balanced binary's first half modulates (§24.3).
    return [
      form,
      form === 'balancedBinary' ? 'dominant' : pick(rng, ['tonic', 'dominant', 'half']),
    ];
  }
  const binary = params.forms.filter((f) => BINARY.includes(f));
  const forms = binary.length > 0 ? binary : BINARY;
  // Half the answers each way: sectional or continuous; following the binary principle or not.
  const yes = randomInt(rng, 2) === 0;
  const end: FirstEnd =
    kind === 'continuity'
      ? yes
        ? 'tonic'
        : pick(rng, ['dominant', 'half'])
      : yes
        ? 'dominant'
        : pick(rng, ['tonic', 'half']);
  const closed = forms.filter((f) => f !== 'balancedBinary');
  // A balanced binary's first half modulates: otherwise ask of the other binaries.
  const form = pick(
    rng,
    end === 'dominant' ? forms : closed.length > 0 ? closed : BINARY.slice(0, 1),
  );
  return [form, end];
}

function generate(rng: Rng, params: SmallFormParams, mode: Mode): Question<SmallFormData> {
  const kind = pick(rng, params.kinds);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const signature =
      params.maxKeyAccidentals > 0
        ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
        : 0;
    const [form, end] = target(rng, kind, params);
    const piece = randomSmallForm(rng, form, end);
    const built = buildForm(piece, keyFromSignature(signature, 'major'));
    if (classifySmallForm(formSections(built)) !== form) continue;
    if (formProblems(built).length > 0) continue;
    return question({ kind, signature, piece }, mode, params);
  }
  throw new Error(`Couldn't build a piece for ${params.kinds.join(', ')}`);
}

const CONTINUITY = [
  { id: 'sectional', label: 'Sectional' },
  { id: 'continuous', label: 'Continuous' },
];
const PRINCIPLE = [
  { id: 'yes', label: 'Yes: it modulates, then returns' },
  { id: 'no', label: 'No' },
];

function answerOf(d: SmallFormData): string {
  const sections = formSections(pieceOf(d));
  if (d.kind === 'continuity') return continuity(sections);
  if (d.kind === 'principle') return followsBinaryPrinciple(sections) ? 'yes' : 'no';
  return classifySmallForm(sections) ?? '';
}

export const formNotation = (piece: FormPieceBuilt, opts: FormLineOptions): Notation => ({
  clef: 'treble',
  keySignature: piece.key,
  columns: [],
  lines: formLines(piece, opts),
  barsPerSystem: PHRASE_BARS,
});

const PROMPTS: Record<Kind, Record<'read' | 'hear', string>> = {
  type: {
    read: 'In {key}, which form is this piece?',
    hear: 'Listen to the whole piece. Which form is it?',
  },
  continuity: {
    read: 'In {key}, is this binary form sectional or continuous?',
    hear: 'Listen. Is this binary form sectional or continuous?',
  },
  principle: {
    read: 'In {key}, does this piece follow the binary principle?',
    hear: 'Listen. Does this piece follow the binary principle?',
  },
};

function question(
  data: SmallFormData,
  mode: Mode,
  params: SmallFormParams,
): Question<SmallFormData> {
  const piece = pieceOf(data);
  const id = `small-${data.kind}-${String(data.signature)}-${data.piece}-${mode}`;
  const answer = answerOf(data);
  const options =
    data.kind === 'continuity'
      ? CONTINUITY
      : data.kind === 'principle'
        ? PRINCIPLE
        : SMALL_FORMS.filter((f) => params.forms.includes(f) || f === answer).map((f) => ({
            id: f,
            label: SMALL_FORM_NAMES[f],
          }));
  return {
    id,
    generator: smallFormGenerator.id,
    mode,
    data,
    prompt: {
      text: PROMPTS[data.kind][mode === 'hear' ? 'hear' : 'read'].replace(
        '{key}',
        formatKey(piece.key),
      ),
      // Asked its type, a piece is written out as played, its phrases numbered: binary and ternary pieces have
      // the same number of phrases, so neither the sections nor the repeats give the answer away (PR 23 review).
      // Asked about a binary piece's sections, they're numbered.
      ...(mode === 'read'
        ? {
            staff:
              data.kind === 'type'
                ? formNotation(playedPiece(piece), { phraseLabels: 'numbers', numerals: true })
                : formNotation(piece, {
                    sections: 'numbers',
                    phraseLabels: 'numbers',
                    numerals: true,
                  }),
          }
        : {}),
      timed: { notes: formSound(piece) },
      timeline: formTimeline(piece, {
        reveal: false,
        numbered: data.kind === 'type' ? 'phrases' : 'sections',
      }),
    },
    input: { kind: 'choice', options },
  };
}

const optionName = (kind: Kind, id: string) =>
  kind === 'continuity'
    ? (CONTINUITY.find((o) => o.id === id)?.label ?? id)
    : kind === 'principle'
      ? (PRINCIPLE.find((o) => o.id === id)?.label ?? id)
      : SMALL_FORM_NAMES[id as SmallForm];

const TOPICS: Record<Kind, string> = {
  type: 'smallForm',
  continuity: 'formContinuity',
  principle: 'binaryPrinciple',
};

function check(q: Question<SmallFormData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Forms don't take ${answer.kind} here`);
  const d = q.data;
  const piece = pieceOf(d);
  const sections = formSections(piece);
  const expected = answerOf(d);
  const correct = answer.id === expected;
  const why =
    d.kind === 'continuity'
      ? explainContinuity(sections)
      : d.kind === 'principle'
        ? explainBinaryPrinciple(sections)
        : explainSmallForm(sections);
  const name = smallFormName(sections) ?? '';
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${why} In full: ${name}.`,
      answer: formNotation(piece, {
        sections: 'letters',
        phraseLabels: 'letters',
        numerals: true,
        cadences: true,
      }),
      audio: [],
      timed: { notes: formSound(piece) },
      timeline: formTimeline(piece, { reveal: true }),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: TOPICS[d.kind],
            expected: optionName(d.kind, expected),
            given: optionName(d.kind, answer.id),
          },
        }),
  };
}

export const smallFormGenerator: Generator<SmallFormParams, SmallFormData> = {
  id: 'smallForm',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(smallFormParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: answerOf(q.data) }),
  focus: (params, c) => {
    if (c.topic === 'formContinuity') return { ...params, kinds: ['continuity'] };
    if (c.topic === 'binaryPrinciple') return { ...params, kinds: ['principle'] };
    if (c.topic !== 'smallForm') return null;
    const form = (label: string) => SMALL_FORMS.find((f) => SMALL_FORM_NAMES[f] === label);
    const pair = confusedPair(form(c.expected), form(c.given));
    return pair ? { ...params, kinds: ['type'], forms: pair } : null;
  },
};
