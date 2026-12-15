/**
 * Six-four chords (book 16.3–16.4, M6a): a second-inversion chord is used in four standard ways, each
 * recognised by what the bass does around it.
 * - cadential:   I⁶₄ on a strong beat before V, after a pre-dominant (IV or ii⁶); it decorates V.
 * - passing:     the bass steps through it (I – V⁶₄ – I⁶, bass 1̂–2̂–3̂).
 * - pedal:       the bass stays put while the upper voices move to it and back (I – IV⁶₄ – I).
 * - arpeggiated: the bass leaps between the members of one chord (I – I⁶ – I⁶₄).
 * read: the progression on a grand staff, Roman numerals below → which kind; hear: a cadence sets the key,
 * then the progression plays → which kind.
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { type Pitch, pitchToMidi } from '../../engine/pitch';
import { parseRoman, romanNumeral } from '../../engine/roman';
import { voiceProgression } from '../../engine/voicing';
import { pick, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { keyCadence, randomKey, romanLabel } from './harmony';
import { parseWith } from './shared';

export const SIX_FOUR_KINDS = ['cadential', 'passing', 'pedal', 'arpeggiated'] as const;
export type SixFourKind = (typeof SIX_FOUR_KINDS)[number];

/**
 * Patterns per kind, in major and minor; the six-four is the chord at `at`. `top` (chord-tone index:
 * 0 root, 1 3rd) puts that note of the last chord in the soprano, for a second voicing of one pattern.
 */
const PATTERNS: Record<
  SixFourKind,
  { major: string[][]; minor: string[][]; at: number[]; top?: number[] }
> = {
  cadential: {
    major: [
      ['IV', 'I6/4', 'V', 'I'],
      ['ii6', 'I6/4', 'V7', 'I'],
    ],
    minor: [
      ['iv', 'i6/4', 'V', 'i'],
      ['ii°6', 'i6/4', 'V7', 'i'],
    ],
    at: [1, 1],
  },
  passing: {
    major: [
      ['I', 'V6/4', 'I6'],
      ['IV', 'I6/4', 'IV6'],
    ],
    minor: [
      ['i', 'V6/4', 'i6'],
      ['iv', 'i6/4', 'iv6'],
    ],
    at: [1, 1],
  },
  // Not V – I⁶₄ – V: that six-four also comes before V over the same bass, so it would be cadential too.
  pedal: {
    major: [
      ['I', 'IV6/4', 'I'],
      ['I', 'IV6/4', 'I'],
    ],
    minor: [
      ['i', 'iv6/4', 'i'],
      ['i', 'iv6/4', 'i'],
    ],
    at: [1, 1],
    top: [0, 1],
  },
  arpeggiated: {
    major: [
      ['I', 'I6', 'I6/4'],
      ['V', 'V6', 'V6/4'],
    ],
    minor: [
      ['i', 'i6', 'i6/4'],
      ['V', 'V6', 'V6/4'],
    ],
    at: [2, 2],
  },
};

const WHY: Record<SixFourKind, string> = {
  cadential:
    'a cadential six-four comes after a pre-dominant and resolves to V over the same bass note: it decorates the dominant',
  passing:
    'in a passing six-four the bass steps up or down through it, between two forms of one chord',
  pedal:
    'in a pedal (neighbouring) six-four the bass holds one note while the upper voices move to the six-four and back',
  arpeggiated: 'in an arpeggiated six-four the bass leaps between the notes of one chord',
};

export const sixFourParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  kinds: z
    .array(z.enum(SIX_FOUR_KINDS))
    .min(2)
    .default([...SIX_FOUR_KINDS]),
});

export type SixFourParams = z.infer<typeof sixFourParamsSchema>;

export interface SixFourData {
  key: KeyContext;
  kind: SixFourKind;
  numerals: string[];
  /** Index of the six-four chord. */
  at: number;
  voicings: Pitch[][];
}

function generate(rng: Rng, params: SixFourParams, mode: Mode): Question<SixFourData> {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const kind = pick(rng, params.kinds);
  const pattern = PATTERNS[kind];
  const index = pick(rng, [0, 1]);
  const numerals = (pattern[key.mode][index] ?? []).slice();
  const at = pattern.at[index] ?? 1;
  const chords = numerals.map((n) => parseRoman(n, key) as ChordId);
  const top = pattern.top?.[index];
  const voicings = voiceProgression(
    chords,
    top === undefined ? undefined : chords[chords.length - 1]?.tones[top],
  );
  const data: SixFourData = { key, kind, numerals, at, voicings };
  return {
    id: `${keyId(key)}-${numerals.join('_')}${top === undefined ? '' : `-${String(top)}`}-${mode}`,
    generator: sixFourGenerator.id,
    mode,
    prompt:
      mode === 'hear'
        ? {
            text: `The cadence sets up the key. One chord of the progression is a six-four: which kind is it?`,
            context: keyCadence(key),
            audio: voicings.map((v) => v.map(pitchToMidi)),
          }
        : {
            text: `In ${formatKey(key)}: ${labels(data).join(' – ')}. What kind of six-four is the ${labels(data)[at] ?? ''}?`,
            staff: shown(data),
          },
    input: {
      kind: 'choice',
      options: params.kinds.map((k) => ({ id: k, label: `${capital(k)} six-four` })),
    },
    data,
  };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function labels(d: SixFourData): string[] {
  return d.numerals.map((n) => {
    const chord = parseRoman(n, d.key);
    const a = chord && romanNumeral(chord, d.key);
    return a ? romanLabel(a) : n;
  });
}

function shown(d: SixFourData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: 'grand',
    keySignature: d.key,
    columns: d.voicings.map((v, i) => ({
      notes: v.map((pitch) => ({ pitch, ...(mark && i === d.at ? { mark } : {}) })),
    })),
  };
}

function check(q: Question<SixFourData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Six-four questions don't take ${answer.kind}`);
  const d = q.data;
  const correct = answer.id === d.kind;
  const progression = labels(d).join(' – ');
  const why = `${progression}: ${WHY[d.kind]}.`;
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes, a ${d.kind} six-four. ${why}`
        : `It's a ${d.kind} six-four, not ${answer.id}. ${why} Watch the bass: ${bassMotion(d)}.`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: d.voicings.map((v) => v.map(pitchToMidi)),
      ...(q.mode === 'hear' ? { context: keyCadence(d.key) } : {}),
    },
    ...(correct ? {} : { confusion: { topic: 'sixFour', expected: d.kind, given: answer.id } }),
  };
}

/** "it steps up", "it stays on C", "it leaps" — what the bass does into and out of the six-four. */
function bassMotion(d: SixFourData): string {
  const bass = d.voicings.map((v) => (v[0] ? pitchToMidi(v[0]) : 0));
  const into = (bass[d.at] ?? 0) - (bass[d.at - 1] ?? 0);
  const out = (bass[d.at + 1] ?? bass[d.at] ?? 0) - (bass[d.at] ?? 0);
  if (into === 0 && (out === 0 || d.at === d.voicings.length - 1)) return 'it holds one note';
  if (Math.abs(into) <= 2 && Math.abs(out) <= 2 && Math.sign(into) === Math.sign(out)) {
    return 'it steps through the six-four in one direction';
  }
  if (d.kind === 'cadential') return 'the six-four and the V after it share the bass note, 5̂';
  return 'it leaps between notes of one chord';
}

export const sixFourGenerator: Generator<SixFourParams, SixFourData> = {
  id: 'sixFour',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(sixFourParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: q.data.kind }),
};
