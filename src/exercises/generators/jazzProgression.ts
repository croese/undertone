/**
 * Jazz progressions (book §31.8, M9b):
 * - read: chords in a key, as symbols and guide tones on the grand staff → which progression; or, with
 *         `substitutes`, a dominant 7th → its tritone substitute.
 * - hear: the same progressions by ear, root and guide tones.
 */
import { z } from 'zod';
import { guideTones, voiceJazz } from '../../engine/jazzVoicing';
import { type JazzChord, makeJazzChord } from '../../engine/jazz';
import { formatKey, keyFromSignature, type KeyContext } from '../../engine/key';
import {
  formatPitchName,
  midiToPitchCandidates,
  parsePitchName,
  type PitchName,
  pitchClass,
  pitchToMidi,
} from '../../engine/pitch';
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
import {
  type JazzProgression,
  PROGRESSION_IDS,
  progressionChords,
  progressionInfo,
  tritoneSubstitute,
} from '../jazzProgressions';
import { parseWith } from './shared';

export const jazzProgressionParamsSchema = z.strictObject({
  progressions: z.array(z.enum(PROGRESSION_IDS)).min(2),
  maxKeyAccidentals: z.number().int().min(0).max(5).default(2),
  /** Read: every other question asks for a tritone substitute instead. */
  substitutes: z.boolean().default(false),
});

export type JazzProgressionParams = z.infer<typeof jazzProgressionParamsSchema>;

export type JazzProgressionData =
  | { ask: 'name'; progression: JazzProgression; key: KeyContext }
  | { ask: 'substitute'; root: PitchName };

const DOMINANTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'D♭', 'E♭', 'G♭', 'A♭', 'B♭'].map(
  parsePitchName,
);

const voicingOf = (chords: readonly JazzChord[]) => voiceJazz(chords, 'guide', '3rd') ?? [];

function staffOf(chords: readonly JazzChord[], mark?: NotationMark): Notation {
  return {
    clef: 'grand',
    columns: voicingOf(chords).map((v) => ({ notes: v.notes.map((pitch) => ({ pitch, mark })) })),
  };
}
const soundOf = (chords: readonly JazzChord[]) =>
  voicingOf(chords).map((v) => v.notes.map(pitchToMidi));

const label = (root: PitchName) => `${formatPitchName(root)}7`;
const symbols = (chords: readonly JazzChord[]) => chords.map((c) => c.symbol).join(' – ');

/** Dominants to offer beside the right one: a half step either side, a 5th away, and the next one down. */
function wrongRoots(root: PitchName): PitchName[] {
  return [1, 2, 5, 7, 11].map((up) => {
    const spellings = midiToPitchCandidates(60 + ((pitchClass(root) + up) % 12));
    const p = spellings.find((s) => s.accidental === 0) ?? spellings.find((s) => s.accidental < 0);
    if (!p) throw new Error('no note there');
    return { letter: p.letter, accidental: p.accidental };
  });
}

function generate(
  rng: Rng,
  params: JazzProgressionParams,
  mode: Mode,
): Question<JazzProgressionData> {
  if (mode === 'read' && params.substitutes && rng.next() < 0.5) {
    const root = pick(rng, DOMINANTS);
    const chord = makeJazzChord(root, '7');
    const wrong = shuffle(rng, wrongRoots(root)).slice(0, 3);
    return {
      id: `sub-${chord.symbol}`,
      generator: jazzProgressionGenerator.id,
      mode,
      prompt: {
        text: `Which chord is the tritone substitute for ${chord.symbol}?`,
        staff: staffOf([chord]),
      },
      input: {
        kind: 'choice',
        options: shuffle(rng, [tritoneSubstitute(root), ...wrong]).map((r) => ({
          id: label(r),
          label: label(r),
        })),
      },
      data: { ask: 'substitute', root },
    };
  }
  const progression = pick(rng, params.progressions);
  const info = progressionInfo(progression);
  const signature = randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals;
  const key = keyFromSignature(signature, info.mode);
  const chords = progressionChords(progression, key);
  return {
    id: `${progression}-${formatKey(key)}-${mode}`,
    generator: jazzProgressionGenerator.id,
    mode,
    prompt:
      mode === 'read'
        ? {
            text: `In ${formatKey(key)}: ${symbols(chords)}. Which progression is this?`,
            staff: staffOf(chords),
          }
        : {
            text: 'Which progression do you hear? Listen to the bass first, then to each chord’s type.',
            audio: soundOf(chords),
          },
    input: {
      kind: 'choice',
      options: params.progressions.map((id) => ({ id, label: progressionInfo(id).name })),
    },
    data: { ask: 'name', progression, key },
  };
}

/** The 3rd and 7th two dominants a tritone apart share, spelled from the first. */
function shared(root: PitchName): string {
  const chord = makeJazzChord(root, '7');
  const g = guideTones(chord);
  return [g?.third, g?.seventh]
    .flatMap((i) => (i === undefined ? [] : (chord.shown[i] ?? [])))
    .map(formatPitchName)
    .join(' and ');
}

/** How to know a progression: by how its bass moves and its chords' types. */
const ABOUT: Record<JazzProgression, string> = {
  'ii-V-I': 'The roots fall by 5ths: a minor 7th, a dominant, then a major 7th to rest on.',
  'ii-V-i': 'The ii has a ♭5 and the last chord is minor.',
  'I-vi-ii-V':
    'It starts on the tonic chord, drops to vi, then falls by 5ths to V, ready to repeat.',
  'iii-vi-ii-V-I': 'Four falls of a 5th, the first three chords all minor 7ths.',
  dominants: 'The roots fall by 5ths and every chord is a dominant 7th.',
  'ii-subV-I':
    'The bass slides down by half steps: ♭II7 stands in for V7, a tritone away, with the same 3rd and 7th.',
  'dominants-sub':
    'The bass falls by half steps on dominant 7ths: every other chord is replaced by the one a tritone away.',
  blues: 'Twelve bars: I, IV in bars 5 and 6, then ii–V and a turnaround.',
};

function check(q: Question<JazzProgressionData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice')
    throw new Error(`Jazz progression questions don't take ${answer.kind} answers`);
  const d = q.data;
  if (d.ask === 'substitute') {
    const right = tritoneSubstitute(d.root);
    const correct = answer.id === label(right);
    const chords = [makeJazzChord(d.root, '7'), makeJazzChord(right, '7')];
    return {
      correct,
      feedback: {
        message: `${correct ? 'Yes' : `It's ${label(right)}, not ${answer.id}`}. Its root is a tritone from ${formatPitchName(d.root)}, and the two chords share their 3rd and 7th, swapped: ${shared(d.root)}.`,
        answer: staffOf(chords, correct ? 'correct' : 'expected'),
        audio: soundOf(chords),
      },
      ...(correct
        ? {}
        : {
            confusion: { topic: 'tritoneSubstitute', expected: label(right), given: answer.id },
          }),
    };
  }
  const chords = progressionChords(d.progression, d.key);
  const name = progressionInfo(d.progression).name;
  const correct = answer.id === d.progression;
  const guess = PROGRESSION_IDS.find((id) => id === answer.id);
  const given = guess ? progressionInfo(guess).name : answer.id;
  return {
    correct,
    feedback: {
      message: `${correct ? `Yes: ${name}` : `It's ${name}, not ${given}`}. ${symbols(chords)} in ${formatKey(d.key)}. ${ABOUT[d.progression]}`,
      answer: staffOf(chords, correct ? 'correct' : 'expected'),
      audio: soundOf(chords),
    },
    ...(correct ? {} : { confusion: { topic: 'jazzProgression', expected: name, given } }),
  };
}

export const jazzProgressionGenerator: Generator<JazzProgressionParams, JazzProgressionData> = {
  id: 'jazzProgression',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(jazzProgressionParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'jazzProgression') return null;
    const id = (name: string) => PROGRESSION_IDS.find((p) => progressionInfo(p).name === name);
    const pair = confusedPair(id(c.expected), id(c.given));
    return pair && { ...params, progressions: pair, substitutes: false };
  },
  generate,
  check,
  solve: ({ data: d }) => ({
    kind: 'choice',
    id: d.ask === 'name' ? d.progression : label(tritoneSubstitute(d.root)),
  }),
};
