/**
 * Impressionist and later sonorities (book ch. 32, M9b), by eye and by ear. `ask` chooses among:
 * - 'technique': a few chords → exact planing, planing within the key, pandiatonic, or a functional progression;
 * - 'stack':     one chord → stacked in 3rds, 4ths, 5ths or 2nds;
 * - 'polychord': read → which two chords; by ear the options are the kinds of chord.
 */
import { z } from 'zod';
import { type ChordId, identifyChord, makeChord } from '../../engine/chord';
import { intervalBetween, parseInterval, transpose } from '../../engine/interval';
import { formatKey, isInKey, keyFromSignature, type KeyContext } from '../../engine/key';
import {
  formatPitch,
  formatPitchName,
  letterIndex,
  parsePitchName,
  type Pitch,
  pitchClass,
  pitchToMidi,
  staffStep,
} from '../../engine/pitch';
import {
  buildStack,
  keyNoteAt,
  makePolychord,
  neighbourIntervals,
  planeExactly,
  planeInKey,
  polychordName,
  readPlaning,
  STACK_KINDS,
  STACKS,
  type StackKind,
} from '../../engine/sonority';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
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
import { parseWith } from './shared';

export const TECHNIQUES = {
  exact: {
    name: 'Planing, one chord type',
    about: 'Every voice moves by the same interval, so every chord is the same type.',
  },
  inKey: {
    name: 'Planing within the key',
    about:
      'The voices move together along the scale, so the shape stays and the chord types change.',
  },
  pandiatonic: {
    name: 'Pandiatonic',
    about:
      'Every note is in the key, but the chords mix its notes freely, with 2nds in them, and don’t lead anywhere.',
  },
  functional: {
    name: 'Functional progression',
    about: 'Triads lead through a dominant to the tonic, and the voices move on their own.',
  },
} as const;
export type Technique = keyof typeof TECHNIQUES;
const TECHNIQUE_IDS = Object.keys(TECHNIQUES) as Technique[];

export const sonorityParamsSchema = z.strictObject({
  ask: z.array(z.enum(['technique', 'stack', 'polychord'])).min(1),
  techniques: z
    .array(z.enum(TECHNIQUE_IDS as [Technique, ...Technique[]]))
    .min(2)
    .default(TECHNIQUE_IDS),
  stacks: z
    .array(z.enum(STACK_KINDS as [StackKind, ...StackKind[]]))
    .min(1)
    .default(STACK_KINDS),
  maxKeyAccidentals: z.number().int().min(0).max(5).default(2),
});

export type SonorityParams = z.infer<typeof sonorityParamsSchema>;

export interface SonorityData {
  ask: SonorityParams['ask'][number];
  /** The answer's id: a technique, a stack, "polychord", or a polychord's name. */
  id: string;
  chords: Pitch[][];
  key?: KeyContext;
  /** A polychord's name, and its two halves. */
  polychord?: string;
  halves?: { lower: Pitch[]; upper: Pitch[] };
}

/** Functional progressions as scale steps above the tonic in octave 3 (0 = C3 in C, 7 = C4). */
const FUNCTIONAL = [
  // I IV V I; I vi ii V I; I V vi IV V I.
  [
    [0, 7, 9, 11],
    [3, 7, 10, 12],
    [4, 6, 8, 11],
    [0, 7, 9, 11],
  ],
  [
    [0, 9, 11, 14],
    [5, 9, 12, 14],
    [1, 10, 12, 15],
    [4, 8, 11, 13],
    [0, 7, 11, 14],
  ],
  [
    [0, 7, 11, 16],
    [4, 8, 11, 13],
    [5, 7, 9, 14],
    [3, 7, 10, 12],
    [4, 6, 8, 11],
    [0, 7, 9, 11],
  ],
];
/** Shapes with a 2nd in them, in steps above their lowest note. */
const PAN_SHAPES = [
  [0, 4, 8, 9],
  [0, 4, 7, 8],
  [0, 5, 6, 9],
  [0, 3, 7, 8],
  [0, 4, 5, 9],
];
const PLANED = ['C3 E3 G3', 'C3 E3 G3 B♭3', 'C3 E♭3 G3 B♭3', 'C3 E3 G3 B♭3 D4'];

/** A stepwise melody of `n` notes in the key, starting near the middle of the staff. */
function melody(rng: Rng, k: KeyContext, n: number): Pitch[] {
  let step = staffStep({ ...k.tonic, octave: 4 }) + 1 + randomInt(rng, 5);
  let direction = pick(rng, [-1, 1]);
  return Array.from({ length: n }, (_, i) => {
    if (i > 0) {
      if (randomInt(rng, 3) === 0) direction = -direction;
      step += direction;
    }
    return keyNoteAt(k, step);
  });
}

/** The functional progressions in a key. From F up, an octave lower, so the upper parts stay near the staff. */
export function functionalProgressions(k: KeyContext): Pitch[][][] {
  const base = staffStep({ ...k.tonic, octave: letterIndex(k.tonic.letter) > 2 ? 2 : 3 });
  return FUNCTIONAL.map((chords) => chords.map((c) => c.map((s) => keyNoteAt(k, base + s))));
}

function chordsFor(rng: Rng, t: Technique, k: KeyContext): Pitch[][] {
  const base = staffStep({ ...k.tonic, octave: 3 });
  const at = (steps: readonly number[]) => steps.map((s) => keyNoteAt(k, base + s));
  if (t === 'functional') return pick(rng, functionalProgressions(k));
  if (t === 'pandiatonic') {
    let last = -1;
    return Array.from({ length: 5 }, () => {
      let i = randomInt(rng, PAN_SHAPES.length);
      if (i === last) i = (i + 1) % PAN_SHAPES.length;
      last = i;
      const from = randomInt(rng, 6);
      return at((PAN_SHAPES[i] ?? []).map((s) => s + from));
    });
  }
  const line = melody(rng, k, 5);
  if (t === 'inKey') {
    const top = staffStep(line[0] as Pitch);
    const shape = [
      ...pick(rng, [
        [0, 2, 4],
        [0, 2, 4, 6],
        [0, 4, 7],
      ]),
    ];
    const height = shape.at(-1) ?? 0;
    return planeInKey(
      shape.map((s) => keyNoteAt(k, top - height + s)),
      line,
      k,
    );
  }
  const parts = pick(rng, PLANED).split(' ');
  const shape = parts.map((n) => ({
    ...parsePitchName(n.slice(0, -1)),
    octave: Number(n.slice(-1)),
  }));
  return planeExactly(shape, line);
}

/** Is it a fair example of only its own technique? */
function fair(t: Technique, chords: Pitch[][], k: KeyContext): boolean {
  if (chords.some((c) => c.some((p) => Math.abs(p.accidental) > 1))) return false;
  const moves = readPlaning(chords);
  if (t === 'exact') return moves === 'exact' && chords.flat().some((p) => !isInKey(p, k));
  return t === 'inKey' ? moves === 'inKey' : moves === null;
}

/** Upper major triads to choose from, as intervals above the lower root (but see `blends`). */
const UPPER = ['m2', 'M2', 'm3', 'd5', 'm6', 'M6'];
const LOWER_ROOTS = ['C', 'D', 'E♭', 'F', 'G', 'A', 'B♭'];

/** Together they're one ordinary triad or seventh chord: E♭ over Cm is just Cm7. */
function blends(upper: ChordId, lower: ChordId): boolean {
  const pcs = [...new Set([...lower.tones, ...upper.tones].map(pitchClass))];
  return identifyChord(pcs.map((pc) => 60 + pc)).length > 0;
}

function polychordParts(rng: Rng): { upper: string; lower: string; wrong: string[] } {
  for (;;) {
    const root = parsePitchName(pick(rng, LOWER_ROOTS));
    const uppers = shuffle(rng, UPPER).map((i) => {
      const { letter, accidental } = transpose({ ...root, octave: 3 }, parseInterval(i), 'up');
      return { letter, accidental };
    });
    const symbols = uppers.map((u) => makeChord(u, 'maj'));
    if (symbols.some((s) => s.tones.some((t) => Math.abs(t.accidental) > 1))) continue;
    const lower = makeChord(root, pick(rng, ['maj', 'min']));
    const names = symbols.filter((s) => !blends(s, lower)).map((s) => s.symbol);
    const [upper, second] = names;
    if (!upper || !second) continue;
    const over = (a: string, b: string) => `${a} over ${b}`;
    return {
      upper,
      lower: lower.symbol,
      wrong: [
        over(lower.symbol, upper),
        over(`${upper}m`, lower.symbol),
        over(second, lower.symbol),
        over(upper, makeChord(root, lower.quality === 'maj' ? 'min' : 'maj').symbol),
      ],
    };
  }
}

const POLYCHORD = 'Polychord (two triads)';
const stackLabel = (k: StackKind) => `${STACKS[k].name} (${STACKS[k].of})`;

function generate(rng: Rng, params: SonorityParams, mode: Mode): Question<SonorityData> {
  const ask = pick(rng, params.ask);
  const k = keyFromSignature(
    randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals,
    'major',
  );
  const make = (
    data: SonorityData,
    text: string,
    options: { id: string; label: string }[],
  ): Question<SonorityData> => ({
    id: `${data.id}-${data.chords.map((c) => c.map(formatPitch).join('')).join('-')}-${mode}`,
    generator: sonorityGenerator.id,
    mode,
    prompt: { text, ...(mode === 'read' ? { staff: shown(data) } : { audio: sound(data) }) },
    input: { kind: 'choice', options },
    data,
  });

  if (ask === 'technique') {
    const id = pick(rng, params.techniques);
    let chords = chordsFor(rng, id, k);
    while (!fair(id, chords, k)) chords = chordsFor(rng, id, k);
    return make(
      { ask, id, chords, key: k },
      mode === 'read'
        ? `In ${formatKey(k)}. How do these chords move?`
        : 'How do these chords move?',
      params.techniques.map((t) => ({ id: t, label: TECHNIQUES[t].name })),
    );
  }
  // By ear, a polychord is told from the stacks, so the options are the same for both.
  const kinds = [
    ...params.stacks.map((s) => ({ id: s, label: stackLabel(s) })),
    ...(params.ask.includes('polychord') && mode === 'hear'
      ? [{ id: 'polychord', label: POLYCHORD }]
      : []),
  ];
  if (ask === 'stack') {
    const id = pick(rng, params.stacks);
    const step = staffStep({ letter: 'C', accidental: 0, octave: id === 'quintal' ? 2 : 3 });
    const bass = keyNoteAt(k, step + (id === 'secundal' ? 5 : 2) + randomInt(rng, 6));
    const chords = [buildStack(k, bass, id, 4)];
    return make(
      { ask, id, chords, key: k },
      mode === 'read' ? 'What is this chord built from?' : 'What kind of chord do you hear?',
      kinds,
    );
  }
  const parts = polychordParts(rng);
  const p = makePolychord(parts.upper, parts.lower);
  const name = polychordName(p);
  const data: SonorityData = {
    ask,
    id: mode === 'read' ? name : 'polychord',
    chords: [[...p.lowerNotes, ...p.upperNotes]],
    polychord: name,
    halves: { lower: p.lowerNotes, upper: p.upperNotes },
  };
  return make(
    data,
    mode === 'read' ? 'Which polychord is this?' : 'What kind of chord do you hear?',
    mode === 'read' ? shuffle(rng, [name, ...parts.wrong]).map((id) => ({ id, label: id })) : kinds,
  );
}

function shown(d: SonorityData, mark?: NotationMark): Notation {
  return {
    clef: 'grand',
    columns: d.chords.map((c) => ({ notes: c.map((pitch) => ({ pitch, mark })) })),
  };
}

/**
 * Several chords in order; one chord together, its lower half, its upper half, then together. Stacks and polychords
 * play the same way, so the number of sounds doesn't give the kind away.
 */
function sound(d: SonorityData): number[][] {
  const chords = d.chords.map((c) => c.map(pitchToMidi));
  const [one = []] = chords;
  if (d.ask === 'technique') return chords;
  return [one, one.slice(0, one.length / 2), one.slice(one.length / 2), one];
}

const WORDS: Record<string, string> = {
  P: 'perfect',
  A: 'augmented',
  d: 'diminished',
  M: 'major',
  m: 'minor',
};

function explain(d: SonorityData): string {
  if (d.ask === 'technique') return TECHNIQUES[d.id as Technique].about;
  const names = (c: readonly Pitch[] = []) => c.map(formatPitchName).join(' ');
  if (d.halves)
    return `${names(d.halves.lower)} below and ${names(d.halves.upper)} above: ${d.polychord ?? ''}.`;
  const [chord = []] = d.chords;
  const { of } = STACKS[d.id as StackKind];
  const odd = neighbourIntervals(chord).find((i) => i[0] === 'A' || i[0] === 'd');
  const at = neighbourIntervals(chord).findIndex((i) => i === odd);
  const pair = odd ? [chord[at], chord[at + 1]] : [];
  const [a, b] = pair;
  const note =
    a && b
      ? ` ${formatPitchName(a)}–${formatPitchName(b)} is ${WORDS[intervalBetween(a, b).quality] ?? ''}, because every note is in the key.`
      : '';
  return `${names(chord)}: each note is one of the ${of} above the last.${note}`;
}

function check(q: Question<SonorityData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice')
    throw new Error(`Sonority questions don't take ${answer.kind} answers`);
  const d = q.data;
  const correct = answer.id === d.id;
  const options = q.input.kind === 'choice' ? q.input.options : [];
  const label = (id: string) => options.find((o) => o.id === id)?.label ?? id;
  const guess =
    d.ask === 'technique' && answer.id in TECHNIQUES
      ? ` ${label(answer.id)}: ${lowerFirst(TECHNIQUES[answer.id as Technique].about)}`
      : '';
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: ${label(d.id)}. ${explain(d)}`
        : `It's ${label(d.id)}, not ${label(answer.id)}. ${explain(d)}${guess}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: sound(d),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: d.ask === 'polychord' && q.mode === 'read' ? 'polychord' : 'sonority',
            expected: label(d.id),
            given: label(answer.id),
          },
        }),
  };
}
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const sonorityGenerator: Generator<SonorityParams, SonorityData> = {
  id: 'sonority',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(sonorityParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'sonority') return null;
    const technique = (l: string) => TECHNIQUE_IDS.find((t) => TECHNIQUES[t].name === l);
    const techniques = confusedPair(technique(c.expected), technique(c.given));
    if (techniques) return { ...params, ask: ['technique'], techniques };
    const stack = (l: string) => STACK_KINDS.find((s) => stackLabel(s) === l);
    const stacks = confusedPair(stack(c.expected), stack(c.given));
    if (stacks) return { ...params, ask: ['stack'], stacks };
    // By ear, one stack against a polychord.
    const one = stack(c.expected) ?? stack(c.given);
    const poly = [c.expected, c.given].includes(POLYCHORD);
    return one && poly ? { ...params, ask: ['stack', 'polychord'], stacks: [one] } : null;
  },
  generate,
  check,
  solve: ({ data }) => ({ kind: 'choice', id: data.id }),
};
