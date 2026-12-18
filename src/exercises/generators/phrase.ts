/**
 * Phrases in combination (book ch. 13, M8b; DECISIONS "M8b decisions"), with `engine/phrase.ts` as the judge:
 * - form, read:   two to four phrases on a staff (a phrase a row, numerals under the bass) → which form?
 * - form, hear:   the same, played, with the phrases on a timeline that follows playback.
 * - cadence:      one phrase, read (no numerals) or heard → which cadence ends it?
 *
 * Pieces are built from the original openings and endings in `content/phrases.ts` (`exercises/phrases.ts`), in a
 * major key: a random choice of openings and cadences, kept when the engine reads it as the form asked for and
 * it has no part-writing faults. So the answer is known by construction and checked by the classifier.
 */
import { z } from 'zod';
import { formatKey, keyFromSignature, type KeyContext } from '../../engine/key';
import {
  CADENCE_ABBR,
  CADENCE_NAMES,
  CADENCES,
  type Cadence,
  classifyPhrases,
  conclusiveness,
  explainCadence,
  explainForm,
  PHRASE_FORM_NAMES,
  PHRASE_FORMS,
  type PhraseForm,
  type PhraseInfo,
} from '../../engine/phrase';
import { PHRASE_ENDINGS } from '../../content/phrases';
import {
  confusedPair,
  type Answer,
  type CheckResult,
  type Generator,
  type Mode,
  type Notation,
  type Question,
} from '../framework/types';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import {
  buildPiece,
  formatSpecs,
  OPENING_IDS,
  parseSpecs,
  PHRASE_BARS,
  type PhrasePiece,
  type PhraseSpec,
  pieceInfos,
  pieceLines,
  pieceProblems,
  pieceSound,
  pieceTimeline,
} from '../phrases';
import { parseWith } from './shared';

const KINDS = ['form', 'cadence'] as const;
type Kind = (typeof KINDS)[number];

const phraseParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1).default(['form']),
  forms: z
    .array(z.enum(PHRASE_FORMS))
    .min(2)
    .default([...PHRASE_FORMS]),
  /** The cadences a cadence question asks about. */
  cadences: z
    .array(z.enum(CADENCES))
    .min(2)
    .default([...CADENCES]),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type PhraseParams = z.infer<typeof phraseParamsSchema>;

export interface PhraseData {
  kind: Kind;
  /** The key (+ sharps, − flats), major. */
  signature: number;
  /** "opening/ending …", as `exercises/phrases.ts` reads it. */
  phrases: string;
}

/** How many phrases each form has here (book §13.8). */
const SIZES: Record<PhraseForm, readonly number[]> = {
  repeatedPhrase: [2],
  parallelPeriod: [2],
  contrastingPeriod: [2],
  phraseGroup: [2, 3],
  phraseChain: [2, 3],
  asymmetricalPeriod: [3],
  doublePeriod: [4],
  repeatedPeriod: [4],
};

/** The cadences forms are built from: the plagal and deceptive cadences are asked about on their own. */
const FORM_CADENCES: readonly Cadence[] = ['pac', 'iac', 'hc'];

const keyOfData = (d: Pick<PhraseData, 'signature'>): KeyContext =>
  keyFromSignature(d.signature, 'major');
const pieceOf = (d: PhraseData) => buildPiece(parseSpecs(d.phrases), keyOfData(d));

/** A random choice of openings and cadences for `size` phrases; one ending per cadence, so letters match music. */
function randomSpecs(rng: Rng, size: number, cadences: readonly Cadence[]): PhraseSpec[] {
  const openings = shuffle(rng, OPENING_IDS).slice(0, size);
  const endings = new Map<Cadence, string>();
  const endingFor = (c: Cadence) => {
    let id = endings.get(c);
    if (!id) {
      id = pick(
        rng,
        PHRASE_ENDINGS.filter((e) => e.cadence === c),
      ).id;
      endings.set(c, id);
    }
    return id;
  };
  // Openings are drawn from a few, so phrases often begin alike.
  const pool = 1 + randomInt(rng, size);
  return Array.from({ length: size }, () => ({
    opening: openings[randomInt(rng, pool)] as string,
    ending: endingFor(pick(rng, cadences)),
  }));
}

/**
 * A clear double period: its first pair isn't a period already (phrase 2 no more conclusive than phrase 1), so
 * only the second pair answers it. HC IAC HC PAC fits §13.8's rule too, but heard as a period, then another, it
 * would be hard to call (PR 21 review).
 */
export const weakFirstPair = (infos: readonly PhraseInfo[]) => {
  const [p1, p2] = infos;
  return !!p1 && !!p2 && conclusiveness(p2.cadence) <= conclusiveness(p1.cadence);
};

function generate(rng: Rng, params: PhraseParams): Question<PhraseData> {
  const kind = pick(rng, params.kinds);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const signature =
      params.maxKeyAccidentals > 0
        ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
        : 0;
    const k = keyFromSignature(signature, 'major');
    let specs: PhraseSpec[];
    if (kind === 'cadence') {
      specs = randomSpecs(rng, 1, [pick(rng, params.cadences)]);
    } else {
      const form = pick(rng, params.forms);
      specs = randomSpecs(rng, pick(rng, SIZES[form]), FORM_CADENCES);
      const infos = buildPiece(specs, k).phrases.map((p) => p.info);
      if (classifyPhrases(infos) !== form) continue;
      if (form === 'doublePeriod' && !weakFirstPair(infos)) continue;
    }
    if (pieceProblems(buildPiece(specs, k)).length > 0) continue;
    return question({ kind, signature, phrases: formatSpecs(specs) }, 'read', params);
  }
  throw new Error(`Couldn't build phrases for ${params.kinds.join(', ')}`);
}

const notation = (piece: PhrasePiece, lines: Notation['lines']): Notation => ({
  clef: 'treble',
  keySignature: piece.key,
  columns: [],
  ...(lines ? { lines } : {}),
  barsPerSystem: PHRASE_BARS,
});

function answerOf(d: PhraseData): string {
  const piece = pieceOf(d);
  if (d.kind === 'cadence') return piece.phrases[0]?.info.cadence ?? 'pac';
  return classifyPhrases(pieceInfos(piece)) ?? '';
}

function question(data: PhraseData, mode: Mode, params: PhraseParams): Question<PhraseData> {
  const piece = pieceOf(data);
  const id = `phrase-${data.kind}-${String(data.signature)}-${data.phrases}-${mode}`;
  const base = { id, generator: phraseGenerator.id, mode, data };
  const timed = { notes: pieceSound(piece) };
  const key = formatKey(piece.key);
  if (data.kind === 'cadence') {
    const answer = answerOf(data) as Cadence;
    const options = CADENCES.filter((c) => params.cadences.includes(c) || c === answer).map(
      (c) => ({
        id: c,
        label: `${CADENCE_ABBR[c]}: ${CADENCE_NAMES[c]}`,
      }),
    );
    return {
      ...base,
      prompt: {
        text:
          mode === 'hear'
            ? 'Which cadence ends this phrase?'
            : `In ${key}, which cadence ends this phrase?`,
        ...(mode === 'read' ? { staff: notation(piece, pieceLines(piece)) } : {}),
        timed,
      },
      input: { kind: 'choice', options },
    };
  }
  const answer = answerOf(data) as PhraseForm;
  const options = PHRASE_FORMS.filter((f) => params.forms.includes(f) || f === answer).map((f) => ({
    id: f,
    label: PHRASE_FORM_NAMES[f],
  }));
  return {
    ...base,
    prompt: {
      text:
        mode === 'hear'
          ? `Listen to these ${String(piece.phrases.length)} phrases. What do they make together?`
          : `In ${key}, what do these ${String(piece.phrases.length)} phrases make together?`,
      ...(mode === 'read'
        ? { staff: notation(piece, pieceLines(piece, { numerals: true, phraseLabels: 'numbers' })) }
        : {}),
      timed,
      timeline: pieceTimeline(piece, false),
    },
    input: { kind: 'choice', options },
  };
}

function check(q: Question<PhraseData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Phrases don't take ${answer.kind} here`);
  const d = q.data;
  const piece = pieceOf(d);
  const expected = answerOf(d);
  const correct = answer.id === expected;
  const isCadence = d.kind === 'cadence';
  const phrase = piece.phrases[0];
  const message = isCadence
    ? phrase
      ? explainCadence(phrase.spans, phrase.melody, piece.key)
      : ''
    : explainForm(pieceInfos(piece));
  const name = (id: string) =>
    isCadence ? CADENCE_ABBR[id as Cadence] : PHRASE_FORM_NAMES[id as PhraseForm];
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${message}`,
      answer: notation(
        piece,
        pieceLines(piece, {
          numerals: true,
          phraseLabels: isCadence ? 'none' : 'letters',
          cadences: true,
        }),
      ),
      audio: [],
      timed: { notes: pieceSound(piece) },
      timeline: pieceTimeline(piece, true),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: isCadence ? 'phraseCadence' : 'phraseForm',
            expected: name(expected),
            given: name(answer.id),
          },
        }),
  };
}

function solve(q: Question<PhraseData>): Answer {
  return { kind: 'choice', id: answerOf(q.data) };
}

export const phraseGenerator: Generator<PhraseParams, PhraseData> = {
  id: 'phraseForm',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(phraseParamsSchema, params),
  generate: (rng, params, mode) => {
    const q = generate(rng, params);
    return question(q.data, mode, params);
  },
  check,
  solve,
  focus: (params, c) => {
    if (c.topic === 'phraseForm') {
      const form = (label: string) => PHRASE_FORMS.find((f) => PHRASE_FORM_NAMES[f] === label);
      const pair = confusedPair(form(c.expected), form(c.given));
      return pair ? { ...params, kinds: ['form'], forms: pair } : null;
    }
    if (c.topic === 'phraseCadence') {
      const cadence = (label: string) => CADENCES.find((x) => CADENCE_ABBR[x] === label);
      const pair = confusedPair(cadence(c.expected), cadence(c.given));
      return pair ? { ...params, kinds: ['cadence'], cadences: pair } : null;
    }
    return null;
  },
};
