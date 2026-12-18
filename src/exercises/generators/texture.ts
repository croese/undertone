/**
 * Accompaniment textures (book ch. 14, M8c; DECISIONS "M8c decisions"): an original progression in a major key
 * plays with one of the book's accompaniment patterns (`engine/texture.ts`, realised by `exercises/textures.ts`).
 * Name the pattern.
 * - read: the pitched parts on staves and every part, drums too, on a step grid;
 * - hear: it plays (at the pattern's usual tempo), with only the chords on a timeline.
 */
import { z } from 'zod';
import { TEXTURE_PROGRESSIONS } from '../../content/textureProgressions';
import { formatKey, keyFromSignature } from '../../engine/key';
import { ACCOMPANIMENT_IDS, ACCOMPANIMENTS, type AccompanimentId } from '../../engine/texture';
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
import { barTimeline, type TextureExample, textureExample } from '../textures';
import { parseWith } from './shared';

const textureParamsSchema = z.strictObject({
  /** The patterns a question chooses from (and offers as answers). */
  patterns: z
    .array(z.enum(ACCOMPANIMENT_IDS))
    .min(2)
    .default(['chorale', 'arpeggios', 'alberti', 'quarters', 'eighths']),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export type TextureParams = z.infer<typeof textureParamsSchema>;

export interface TextureData {
  pattern: AccompanimentId;
  progression: string;
  /** The key (+ sharps, − flats), major. */
  signature: number;
  /** The patterns offered. */
  options: AccompanimentId[];
}

/** `neutral` for the prompt: part names that don't name the pattern (the feedback names them). */
const exampleOf = (d: TextureData, neutral = false): TextureExample =>
  textureExample(d.pattern, d.progression, keyFromSignature(d.signature, 'major'), { neutral });

const notation = (ex: TextureExample): Notation => ({
  clef: 'treble',
  keySignature: ex.key,
  columns: [],
  lines: ex.lines,
  barsPerSystem: 2,
});

function generate(rng: Rng, params: TextureParams, mode: Mode): Question<TextureData> {
  const signature =
    params.maxKeyAccidentals > 0
      ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
      : 0;
  const data: TextureData = {
    pattern: pick(rng, params.patterns),
    progression: pick(rng, TEXTURE_PROGRESSIONS).id,
    signature,
    options: [...params.patterns],
  };
  const ex = exampleOf(data, true);
  const key = formatKey(ex.key);
  return {
    id: `texture-${data.pattern}-${data.progression}-${String(signature)}-${mode}`,
    generator: textureGenerator.id,
    mode,
    data,
    prompt:
      mode === 'read'
        ? {
            text: `An accompaniment in ${key}, written out, with every part on the grid. Which pattern is it?`,
            staff: notation(ex),
            grid: ex.grid,
            timed: { notes: ex.sound },
            timeline: ex.timeline,
          }
        : {
            text: 'Listen to the accompaniment. Which pattern is it?',
            timed: { notes: ex.sound },
            // Bars, not chords: the chorale's two chords a bar would give it away.
            timeline: barTimeline(ex.timeline.length / ex.timeline.beatsPerBar, ex.bpm),
          },
    input: {
      kind: 'choice',
      options: ACCOMPANIMENT_IDS.filter((id) => data.options.includes(id)).map((id) => ({
        id,
        label: ACCOMPANIMENTS[id].name,
      })),
    },
  };
}

function check(q: Question<TextureData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Textures don't take ${answer.kind} here`);
  const ex = exampleOf(q.data);
  const right = ACCOMPANIMENTS[q.data.pattern];
  const correct = answer.id === q.data.pattern;
  const given = ACCOMPANIMENTS[answer.id as AccompanimentId] as
    (typeof ACCOMPANIMENTS)[AccompanimentId] | undefined;
  const message = correct
    ? `Yes: ${right.name}. ${right.hint}`
    : `It’s ${right.name}: ${right.hint}${given ? ` ${given.name} would be different: ${given.hint}` : ''}`;
  return {
    correct,
    feedback: {
      message,
      answer: notation(ex),
      audio: [],
      timed: { notes: ex.sound },
      timeline: ex.timeline,
      grid: ex.grid,
    },
    ...(correct
      ? {}
      : {
          confusion: { topic: 'texture', expected: right.name, given: given?.name ?? answer.id },
        }),
  };
}

const byName = (name: string) => ACCOMPANIMENT_IDS.find((id) => ACCOMPANIMENTS[id].name === name);

export const textureGenerator: Generator<TextureParams, TextureData> = {
  id: 'texture',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(textureParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: q.data.pattern }),
  focus: (params, c) => {
    if (c.topic !== 'texture') return null;
    const pair = confusedPair(byName(c.expected), byName(c.given));
    return pair ? { ...params, patterns: pair } : null;
  },
};
