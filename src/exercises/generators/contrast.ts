/**
 * Contrast between sections (book ch. 15, M8c; DECISIONS "M8c decisions"): two sections of an original tune
 * play, the second with one of the book's elements changed (`exercises/contrast.ts`). Which changed? Hear only:
 * on paper most of the elements (timbre, dynamics, articulation) are a word, not something to find.
 */
import { z } from 'zod';
import { keyFromSignature } from '../../engine/key';
import {
  CONTRAST_TUNES,
  contrastPlayback,
  contrastTune,
  DEFAULT_SETTINGS,
  describe,
  ELEMENT_NAMES,
  ELEMENT_VALUES,
  ELEMENTS,
  type Element,
  flip,
  type SectionSettings,
  valueWords,
} from '../contrast';
import { pick, randomInt, type Rng } from '../framework/rng';
import {
  confusedPair,
  type Answer,
  type CheckResult,
  type Generator,
  type Mode,
  type Question,
} from '../framework/types';
import { parseWith } from './shared';

const contrastParamsSchema = z.strictObject({
  /** The elements a question may change (and offers as answers). */
  elements: z
    .array(z.enum(ELEMENTS))
    .min(2)
    .default(['harmony', 'texture', 'dynamics', 'register']),
  /** Start each question from a random section (not the plain default), so nothing is a giveaway. */
  varied: z.boolean().default(false),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type ContrastParams = z.infer<typeof contrastParamsSchema>;

export interface ContrastData {
  tune: string;
  signature: number;
  /** The first section. */
  first: SectionSettings;
  element: Element;
  options: Element[];
}

const second = (d: ContrastData) => flip(d.first, d.element);

function randomSettings(rng: Rng): SectionSettings {
  const out = { ...DEFAULT_SETTINGS } as Record<Element, string>;
  for (const e of ELEMENTS) {
    const values = ELEMENT_VALUES[e] as readonly string[];
    // Medium dynamics is for lessons: a drill section is soft or loud.
    out[e] = pick(rng, e === 'dynamics' ? values.slice(0, 2) : values);
  }
  return out as SectionSettings;
}

function playback(d: ContrastData, reveal: boolean) {
  const tune = contrastTune(d.tune, keyFromSignature(d.signature, 'major'));
  return contrastPlayback(
    tune,
    [
      { name: 'Section 1', settings: d.first },
      { name: 'Section 2', settings: second(d) },
    ],
    { reveal },
  );
}

function generate(rng: Rng, params: ContrastParams, mode: Mode): Question<ContrastData> {
  const signature =
    params.maxKeyAccidentals > 0
      ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
      : 0;
  const element = pick(rng, params.elements);
  // Either way round: soft then loud, or loud then soft.
  const base = params.varied ? randomSettings(rng) : DEFAULT_SETTINGS;
  const first = randomInt(rng, 2) === 0 ? base : flip(base, element);
  const data: ContrastData = {
    tune: pick(rng, CONTRAST_TUNES),
    signature,
    first,
    element,
    options: [...params.elements],
  };
  const { notes, timeline } = playback(data, false);
  return {
    id: `contrast-${data.tune}-${String(signature)}-${element}-${ELEMENTS.map((e) => first[e]).join('.')}-${mode}`,
    generator: contrastGenerator.id,
    mode,
    data,
    prompt: {
      text: 'Two sections of the same tune. What changes in the second?',
      timed: { notes },
      timeline,
    },
    input: {
      kind: 'choice',
      options: ELEMENTS.filter((e) => data.options.includes(e)).map((e) => ({
        id: e,
        label: ELEMENT_NAMES[e],
      })),
    },
  };
}

function check(q: Question<ContrastData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Contrast doesn't take ${answer.kind} here`);
  const d = q.data;
  const k = keyFromSignature(d.signature, 'major');
  const b = second(d);
  const correct = answer.id === d.element;
  const change = `${ELEMENT_NAMES[d.element]}: ${valueWords(d.element, d.first, k)} in the first section, ${valueWords(d.element, b, k)} in the second.`;
  const same = `Everything else stays: ${describe(d.first, k)
    .split(', ')
    .filter((_, i) => ELEMENTS[i] !== d.element)
    .join(', ')}.`;
  const given = answer.id as Element;
  const wrong =
    !correct && ELEMENTS.includes(given)
      ? ` The ${ELEMENT_NAMES[given].toLowerCase()} is the same in both: ${valueWords(given, d.first, k)}.`
      : '';
  const { notes, timeline } = playback(d, true);
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${change}${wrong} ${same}`,
      answer: { clef: 'treble', keySignature: { ...k }, columns: [] },
      audio: [],
      timed: { notes },
      timeline,
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: 'contrast',
            expected: ELEMENT_NAMES[d.element],
            given: ELEMENT_NAMES[given],
          },
        }),
  };
}

const byName = (name: string) => ELEMENTS.find((e) => ELEMENT_NAMES[e] === name);

export const contrastGenerator: Generator<ContrastParams, ContrastData> = {
  id: 'contrast',
  modes: ['hear'],
  parse: (params) => parseWith(contrastParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: q.data.element }),
  focus: (params, c) => {
    if (c.topic !== 'contrast') return null;
    const pair = confusedPair(byName(c.expected), byName(c.given));
    return pair ? { ...params, elements: pair } : null;
  },
};
