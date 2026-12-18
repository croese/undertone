/**
 * Sonata and rondo forms (book ch. 25, M8d; DECISIONS "M8d decisions"), with `engine/form.ts` as the judge:
 * - form:  an original miniature → sonata, sonatina, five-part rondo, seven-part rondo or sonata rondo? Read: its
 *          plan, a section a block (A, B, C, Transition, Development…) over the keys. Hear: it plays, its large
 *          sections numbered on a timeline that follows it.
 * - key:   heard: the miniature's first section, then one of its episodes or second themes → which key is the
 *          second in (V, IV, vi)? Read: that section on a staff in the home key's signature, no numerals.
 *
 * Miniatures are built from the phrase openings and endings of `content/phrases.ts` (`exercises/forms.ts`): a
 * random choice of themes and keys for the form asked, kept when the engine reads it as that form and it has no
 * part-writing or range problems.
 */
import { z } from 'zod';
import { PHRASE_ENDINGS, PHRASE_OPENINGS } from '../../content/phrases';
import {
  classifyLargeForm,
  explainLargeForm,
  KEY_DEGREE_NAMES,
  type KeyDegree,
  LARGE_FORM_NAMES,
  LARGE_FORMS,
  type LargeForm,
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
  type Question,
} from '../framework/types';
import {
  buildForm,
  type FormPieceBuilt,
  formPlan,
  formProblems,
  formSound,
  formTimeline,
  keyAt,
  LARGE_QUARTER_SECONDS,
  largeGroups,
  largeSections,
  sectionsText,
  THEME_WORDS,
} from '../forms';
import { parseWith } from './shared';
import { formNotation } from './smallForm';

const KINDS = ['form', 'key'] as const;
type Kind = (typeof KINDS)[number];

/** The keys an episode or second theme goes to here. */
const AWAY = ['V', 'IV', 'vi'] as const;

const largeFormParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1).default(['form']),
  /** The keys a key question asks about. */
  keys: z
    .array(z.enum(AWAY))
    .min(2)
    .default([...AWAY]),
  forms: z
    .array(z.enum(LARGE_FORMS))
    .min(2)
    .default([...LARGE_FORMS]),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type LargeFormParams = z.infer<typeof largeFormParamsSchema>;

export interface LargeFormData {
  kind: Kind;
  /** The key (+ sharps, − flats), major. */
  signature: number;
  /** The miniature, as `exercises/forms.ts` reads it. */
  piece: string;
  /** key: the large section asked about (its index in `largeGroups`). */
  section?: number;
}

const OPENINGS = PHRASE_OPENINGS.map((o) => o.id);
const endings = (c: Cadence) => PHRASE_ENDINGS.filter((e) => e.cadence === c).map((e) => e.id);

/** A random miniature in `form`. */
export function randomLargeForm(rng: Rng, form: LargeForm): string {
  const [oA = '', oB = '', oC = '', oT = ''] = shuffle(rng, OPENINGS);
  const hc = () => pick(rng, endings('hc'));
  const pac = () => pick(rng, endings('pac'));
  const a = `${oA}/${hc()} ${oA}/${pac()}`;
  const bEnd = [hc(), pac()];
  const theme = (o: string, k: KeyDegree, [h, p]: string[]) => `${o}@${k}/${h} ${o}@${k}/${p}`;
  const transition = (k: KeyDegree) => `T=Transition: ${oT}/${hc()}@${k}`;
  // A retransition leads back to the refrain: it doesn't begin like it (PR 23 review).
  const retransition = (k: KeyDegree) =>
    `R=Retransition: ${pick(
      rng,
      OPENINGS.filter((o) => o !== oA),
    )}@${k}/${hc()}@I`;
  // A development works over earlier themes: the openings of A and B, in other keys (PR 23 review).
  const dev = () => {
    const [d1, d2] = shuffle(rng, ['vi', 'ii', 'IV'] as const);
    return `Dev=Development: ${pick(rng, [oA, oB])}@${d1}/${hc()} ${pick(rng, [oA, oB])}@${d2}/${hc()}@I`;
  };
  if (form === 'sonata' || form === 'sonatina') {
    const exposition = [
      `A=Exposition: ${a}`,
      transition('V'),
      `B=Secondary theme: ${theme(oB, 'V', bEnd)}`,
    ];
    const recap = [
      `A=Recapitulation: ${a}`,
      `T=Transition: ${oT}/${hc()}`,
      `B=Secondary theme: ${theme(oB, 'I', bEnd)}`,
    ];
    const middle = form === 'sonata' ? [dev()] : [retransition('V')];
    return [...exposition, ...middle, ...recap].join(' | ');
  }
  const kB = pick(
    rng,
    AWAY.filter((k) => k !== 'vi'),
  );
  const kC = pick(
    rng,
    AWAY.filter((k) => k !== kB),
  );
  const b = (k: KeyDegree) =>
    k === 'I'
      ? [`B=Episode 1, in the tonic: ${theme(oB, 'I', bEnd)}`]
      : [transition(k), `B=Episode 1: ${theme(oB, k, bEnd)}`, retransition(k)];
  const c = [`C=Episode 2: ${theme(oC, kC, [hc(), pac()])}`, retransition(kC)];
  const refrain = `A=Refrain: ${a}`;
  const parts: string[][] =
    form === 'fivePartRondo'
      ? randomInt(rng, 3) === 0
        ? [[refrain], b(kB), [refrain], b(kB), [refrain]]
        : [[refrain], b(kB), [refrain], c, [refrain]]
      : form === 'sevenPartRondo'
        ? [[refrain], b(kB), [refrain], c, [refrain], b('I'), [refrain]]
        : [[refrain], b(kB), [refrain], [dev()], [refrain], b('I'), [refrain]];
  return parts.flat().join(' | ');
}

const pieceOf = (d: Pick<LargeFormData, 'signature' | 'piece'>) =>
  buildForm(d.piece, keyFromSignature(d.signature, 'major'));

/** The groups a key question can ask about: a theme or episode away from the tonic. */
const awayGroups = (piece: FormPieceBuilt) =>
  largeGroups(piece)
    .map((g, i) => ({ ...g, i }))
    .filter((g) => (g.theme === 'B' || g.theme === 'C') && g.key !== 'I');

function generate(rng: Rng, params: LargeFormParams, mode: Mode): Question<LargeFormData> {
  const kind = pick(rng, params.kinds);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const signature =
      params.maxKeyAccidentals > 0
        ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
        : 0;
    const form = pick(rng, params.forms);
    const piece = randomLargeForm(rng, form);
    const built = buildForm(piece, keyFromSignature(signature, 'major'));
    if (classifyLargeForm(largeSections(built)) !== form) continue;
    if (formProblems(built).length > 0) continue;
    if (kind === 'key') {
      const away = awayGroups(built).filter((g) =>
        (params.keys as readonly KeyDegree[]).includes(g.key),
      );
      if (away.length === 0) continue;
      return question({ kind, signature, piece, section: pick(rng, away).i }, mode, params);
    }
    return question({ kind, signature, piece }, mode, params);
  }
  throw new Error(`Couldn't build a miniature for ${params.forms.join(', ')}`);
}

/** The section a key question asks about (its theme, without what follows it), as text. */
function askedText(d: LargeFormData, piece: FormPieceBuilt): string {
  return sectionsText(d.piece, [largeGroups(piece)[d.section ?? 0]?.sections[0] ?? 0]);
}

/** The key question's excerpt, heard: the first section (in the tonic), then the one asked about. */
function excerpt(d: LargeFormData): FormPieceBuilt {
  const full = pieceOf(d);
  const asked = largeGroups(full)[d.section ?? 0]?.sections[0] ?? 0;
  return buildForm(sectionsText(d.piece, [0, asked]), full.key);
}

/** The excerpt's timeline: the first section, then section n, unnamed. */
function excerptTimeline(part: FormPieceBuilt, n: number, reveal: boolean) {
  const t = formTimeline(part, { reveal, large: true, quarterSeconds: LARGE_QUARTER_SECONDS });
  if (reveal) return t;
  const labels = ['1 (the tonic)', String(n)];
  return {
    ...t,
    rows: t.rows.map((r) => ({
      ...r,
      spans: r.spans.map((s, i) => ({
        ...s,
        label: labels[i] ?? s.label,
        detail: `Section ${labels[i] ?? ''}`,
      })),
    })),
  };
}

const keyLabel = (k: KeyDegree) => `${k}: ${KEY_DEGREE_NAMES[k]}`;

function answerOf(d: LargeFormData): string {
  const piece = pieceOf(d);
  if (d.kind === 'key') return largeGroups(piece)[d.section ?? 0]?.key ?? 'I';
  return classifyLargeForm(largeSections(piece)) ?? '';
}

function question(
  data: LargeFormData,
  mode: Mode,
  params: LargeFormParams,
): Question<LargeFormData> {
  const piece = pieceOf(data);
  const id = `large-${data.kind}-${String(data.signature)}-${data.piece}-${String(data.section ?? '')}-${mode}`;
  const base = { id, generator: largeFormGenerator.id, mode, data };
  const key = formatKey(piece.key);
  if (data.kind === 'key') {
    const n = (data.section ?? 0) + 1;
    const answer = answerOf(data);
    const options = AWAY.filter((k) => params.keys.includes(k) || k === answer).map((k) => ({
      id: k,
      label: keyLabel(k),
    }));
    const part = excerpt(data);
    return {
      ...base,
      prompt: {
        text:
          mode === 'hear'
            ? `A piece in ${key}: its first section, then section ${String(n)}. Which key is section ${String(n)} in?`
            : `A section of a piece in ${key}. Which key is it in?`,
        ...(mode === 'read'
          ? {
              staff: formNotation(buildForm(askedText(data, piece), piece.key), {
                phraseLabels: 'numbers',
              }),
            }
          : {}),
        timed: {
          notes: formSound(
            mode === 'read' ? buildForm(askedText(data, piece), piece.key) : part,
            LARGE_QUARTER_SECONDS,
          ),
        },
        ...(mode === 'hear' ? { timeline: excerptTimeline(part, n, false) } : {}),
      },
      input: { kind: 'choice', options },
    };
  }
  const answer = answerOf(data) as LargeForm;
  const options = LARGE_FORMS.filter((f) => params.forms.includes(f) || f === answer).map((f) => ({
    id: f,
    label: LARGE_FORM_NAMES[f],
  }));
  return {
    ...base,
    prompt: {
      text:
        mode === 'hear'
          ? 'Listen to the whole piece, its large sections numbered. Which form is it?'
          : `The plan of a piece in ${key}: its sections and keys. Which form is it?`,
      timed: { notes: formSound(piece, LARGE_QUARTER_SECONDS) },
      timeline:
        mode === 'hear'
          ? formTimeline(piece, {
              reveal: false,
              large: true,
              quarterSeconds: LARGE_QUARTER_SECONDS,
            })
          : formPlan(piece, LARGE_QUARTER_SECONDS),
    },
    input: { kind: 'choice', options },
  };
}

function explainKey(piece: FormPieceBuilt, section: number): string {
  const g = largeGroups(piece)[section];
  if (!g) return '';
  const word = THEME_WORDS[g.theme] ?? g.theme;
  return `Section ${String(section + 1)} (${word}) is in ${formatKey(keyAt(piece.key, g.key))}, ${KEY_DEGREE_NAMES[g.key]} (${g.key}) of ${formatKey(piece.key)}.`;
}

function check(q: Question<LargeFormData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Forms don't take ${answer.kind} here`);
  const d = q.data;
  const piece = pieceOf(d);
  const expected = answerOf(d);
  const correct = answer.id === expected;
  const isKey = d.kind === 'key';
  const message = isKey
    ? explainKey(piece, d.section ?? 0)
    : explainLargeForm(largeSections(piece));
  const name = (id: string) =>
    isKey ? keyLabel(id as KeyDegree) : LARGE_FORM_NAMES[id as LargeForm];
  const sound = isKey ? excerpt(d) : piece;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${message}`,
      answer: { clef: 'treble', keySignature: piece.key, columns: [] },
      audio: [],
      timed: { notes: formSound(sound, LARGE_QUARTER_SECONDS) },
      timeline: formTimeline(sound, {
        reveal: true,
        large: true,
        quarterSeconds: LARGE_QUARTER_SECONDS,
      }),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: isKey ? 'largeFormKey' : 'largeForm',
            expected: name(expected),
            given: name(answer.id),
          },
        }),
  };
}

export const largeFormGenerator: Generator<LargeFormParams, LargeFormData> = {
  id: 'largeForm',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(largeFormParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: answerOf(q.data) }),
  focus: (params, c) => {
    if (c.topic === 'largeFormKey') {
      const k = (label: string) => AWAY.find((x) => keyLabel(x) === label);
      const pair = confusedPair(k(c.expected), k(c.given));
      return pair ? { ...params, kinds: ['key'], keys: pair } : null;
    }
    if (c.topic !== 'largeForm') return null;
    const form = (label: string) => LARGE_FORMS.find((f) => LARGE_FORM_NAMES[f] === label);
    const pair = confusedPair(form(c.expected), form(c.given));
    return pair ? { ...params, kinds: ['form'], forms: pair } : null;
  },
};
