/**
 * Performance markings (ch. 4's extra lesson): a sign or a word on a few notes → what it tells you to do. The feedback
 * plays the notes as marked. Read only: the skill is reading the page.
 */
import { z } from 'zod';
import { parseMarkings, performMarkings } from '../../engine/markings';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { parseRhythm, valueTicks } from '../../engine/rhythm';
import { pick, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { capitalise, parseWith } from './shared';

const GROUPS = ['dynamics', 'articulation', 'tempo', 'structure'] as const;
type Group = (typeof GROUPS)[number];

interface Item {
  id: string;
  group: Group;
  /** What it's called, as in "This is …". */
  name: string;
  /** What it tells you to do: the answer. */
  meaning: string;
  /** On four notes, in the markings text format. */
  marks: string;
  /** Two signs in the same set are never offered together: their meanings overlap. */
  like?: string;
}

const ITEMS: readonly Item[] = [
  { id: 'pp', group: 'dynamics', name: 'pianissimo', meaning: 'very quiet', marks: '0:pp' },
  { id: 'p', group: 'dynamics', name: 'piano', meaning: 'quiet', marks: '0:p' },
  { id: 'mp', group: 'dynamics', name: 'mezzo piano', meaning: 'moderately quiet', marks: '0:mp' },
  { id: 'mf', group: 'dynamics', name: 'mezzo forte', meaning: 'moderately loud', marks: '0:mf' },
  { id: 'f', group: 'dynamics', name: 'forte', meaning: 'loud', marks: '0:f' },
  { id: 'ff', group: 'dynamics', name: 'fortissimo', meaning: 'very loud', marks: '0:ff' },
  {
    id: 'cresc',
    group: 'dynamics',
    name: 'a crescendo',
    meaning: 'gradually get louder',
    marks: '0-3:cresc',
  },
  {
    id: 'dim',
    group: 'dynamics',
    name: 'a diminuendo (or decrescendo)',
    meaning: 'gradually get quieter',
    marks: '0-3:dim',
  },
  {
    id: 'staccato',
    group: 'articulation',
    name: 'staccato',
    meaning: 'play the notes short and separate',
    marks: '0:staccato 1:staccato 2:staccato 3:staccato',
  },
  {
    id: 'slur',
    group: 'articulation',
    name: 'a slur',
    meaning: 'join the notes smoothly, with no gaps',
    marks: '0-3:slur',
    like: 'long',
  },
  {
    id: 'tenuto',
    group: 'articulation',
    name: 'tenuto',
    meaning: 'hold each marked note for its full length',
    marks: '0:tenuto 1:tenuto 2:tenuto 3:tenuto',
    like: 'long',
  },
  {
    id: 'accent',
    group: 'articulation',
    name: 'an accent',
    meaning: 'stress the marked note',
    marks: '2:accent',
    like: 'stress',
  },
  {
    id: 'marcato',
    group: 'articulation',
    name: 'marcato',
    meaning: 'stress the marked note strongly',
    marks: '2:marcato',
    like: 'stress',
  },
  {
    id: 'largo',
    group: 'tempo',
    name: 'Largo',
    meaning: 'very slow and broad',
    marks: 'tempo=Largo',
    like: 'slow',
  },
  {
    id: 'adagio',
    group: 'tempo',
    name: 'Adagio',
    meaning: 'slow',
    marks: 'tempo=Adagio',
    like: 'slow',
  },
  {
    id: 'andante',
    group: 'tempo',
    name: 'Andante',
    meaning: 'at a walking pace',
    marks: 'tempo=Andante',
  },
  {
    id: 'allegro',
    group: 'tempo',
    name: 'Allegro',
    meaning: 'fast',
    marks: 'tempo=Allegro',
    like: 'fast',
  },
  {
    id: 'presto',
    group: 'tempo',
    name: 'Presto',
    meaning: 'very fast',
    marks: 'tempo=Presto',
    like: 'fast',
  },
  { id: 'rit', group: 'tempo', name: 'ritardando', meaning: 'gradually slow down', marks: '1:rit' },
  {
    id: 'accel',
    group: 'tempo',
    name: 'accelerando',
    meaning: 'gradually speed up',
    marks: '1:accel',
  },
  {
    id: 'fermata',
    group: 'structure',
    name: 'a fermata',
    meaning: 'hold the note longer than written',
    marks: '3:fermata',
  },
  {
    id: 'breath',
    group: 'structure',
    name: 'a breath mark',
    meaning: 'leave a small gap, as if to breathe',
    marks: '1:breath',
    like: 'gap',
  },
  {
    id: 'caesura',
    group: 'structure',
    name: 'a caesura',
    meaning: 'stop completely for a moment',
    marks: '1:caesura',
    like: 'gap',
  },
  {
    id: 'repeat',
    group: 'structure',
    name: 'a repeat sign',
    meaning: 'play the music again',
    marks: '3:repeat-end',
  },
  {
    id: '8va',
    group: 'structure',
    name: '8va',
    meaning: 'play an octave higher than written',
    marks: '0-3:8va',
  },
];

/** Wrong meanings for a group with too few of its own. An accent looks like a short diminuendo hairpin. */
const FILLERS: Partial<Record<Group, readonly string[]>> = { articulation: ['cresc', 'dim'] };

/** Beats a minute for the tempo words; everything else is played at 100. */
const BPM: Record<string, number> = {
  largo: 46,
  adagio: 66,
  andante: 84,
  allegro: 132,
  presto: 184,
};

export const markingParamsSchema = z.strictObject({
  groups: z.array(z.enum(GROUPS)).min(1),
});

export type MarkingParams = z.infer<typeof markingParamsSchema>;

export interface MarkingData {
  item: string;
  /** The four notes it's written on. */
  notes: string[];
}

const TUNES = [
  ['C5', 'D5', 'E5', 'C5'],
  ['G4', 'B4', 'A4', 'G4'],
  ['E5', 'D5', 'C5', 'D5'],
  ['A4', 'C5', 'B4', 'A4'],
];
const RHYTHM = 'q q q q';

function itemOf(id: string): Item {
  const item = ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`Unknown marking "${id}"`);
  return item;
}

function notation(d: MarkingData, mark?: 'correct' | 'expected'): Notation {
  const events = parseRhythm(RHYTHM);
  return {
    clef: 'treble',
    columns: d.notes.map((n, i) => ({
      notes: [{ pitch: parsePitch(n), ...(mark ? { mark } : {}) }],
      duration: events[i]?.duration ?? { value: 'q', dots: 0 },
    })),
    rhythm: { timeSignature: { beats: 4, unit: 4 }, markings: itemOf(d.item).marks },
  };
}

function generate(rng: Rng, params: MarkingParams, mode: Mode): Question<MarkingData> {
  const pool = ITEMS.filter((i) => params.groups.includes(i.group));
  const item = pick(rng, pool);
  const chosen = [item];
  // Wrong meanings from the same group, so the answer isn't given away by its subject.
  const others = [
    ...shuffle(
      rng,
      ITEMS.filter((i) => i.group === item.group),
    ),
    ...shuffle(rng, FILLERS[item.group] ?? []).map(itemOf),
  ];
  for (const o of others) {
    if (chosen.length === 4) break;
    if (!chosen.some((c) => c.id === o.id || (c.like && c.like === o.like))) chosen.push(o);
  }
  const data: MarkingData = { item: item.id, notes: pick(rng, TUNES) };
  return {
    id: `${item.id}-${data.notes.join('')}-${mode}`,
    generator: markingGenerator.id,
    mode,
    prompt: { text: 'What does the marking on these notes tell you?', staff: notation(data) },
    input: {
      kind: 'choice',
      options: shuffle(rng, chosen).map((c) => ({ id: c.id, label: capitalise(c.meaning) })),
    },
    data,
  };
}

function check(q: Question<MarkingData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice')
    throw new Error(`Marking questions don't take ${answer.kind} answers`);
  const item = itemOf(q.data.item);
  const correct = answer.id === item.id;
  const fact = `This is ${item.name}: ${item.meaning}.`;
  const other = correct ? undefined : itemOf(answer.id);
  return {
    correct,
    feedback: {
      message: other
        ? `${fact} “${capitalise(other.meaning)}” would be ${other.name}.`
        : `Yes. ${fact}`,
      answer: notation(q.data, correct ? 'correct' : 'expected'),
      audio: [],
      timed: {
        notes: performMarkings(
          parseRhythm(RHYTHM),
          q.data.notes.map((n) => [pitchToMidi(parsePitch(n))]),
          parseMarkings(item.marks),
          60 / (BPM[item.id] ?? 100) / valueTicks('q'),
        ),
      },
    },
    ...(other ? { confusion: { topic: 'marking', expected: item.name, given: other.name } } : {}),
  };
}

export const markingGenerator: Generator<MarkingParams, MarkingData> = {
  id: 'marking',
  modes: ['read'],
  // An extra lesson's drill: the placement test keeps to the book's sections.
  placement: false,
  parse: (params) => parseWith(markingParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: q.data.item }),
};
