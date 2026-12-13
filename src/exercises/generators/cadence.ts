/**
 * Cadences (book ch. 7.4): a short phrase in a key, in four voices, ends with one of
 * - perfect authentic (PAC): V–I, both in root position, the tonic on top of the last chord;
 * - imperfect authentic (IAC): V–I with another note on top, or with V inverted;
 * - half (HC): it stops on V;
 * - plagal (PC): IV–I;
 * - deceptive (DC): V–vi instead of V–I.
 * read: shown on a grand staff with the key signature; hear: played. The answer is the cadence type.
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { formatPitchName, type Pitch, type PitchName, pitchToMidi } from '../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../engine/roman';
import { voiceProgression } from '../../engine/voicing';
import { pick, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { confusedPair } from '../framework/types';
import { randomKey, romanLabel } from './harmony';
import { parseWith } from './shared';

const TYPES = ['pac', 'iac', 'hc', 'pc', 'dc'] as const;
type CadenceType = (typeof TYPES)[number];

/** In a sentence: "a perfect authentic cadence (PAC)". */
const NAMES: Record<CadenceType, string> = {
  pac: 'a perfect authentic cadence (PAC)',
  iac: 'an imperfect authentic cadence (IAC)',
  hc: 'a half cadence (HC)',
  pc: 'a plagal cadence (PC)',
  dc: 'a deceptive cadence (DC)',
};

const LABELS: Record<CadenceType, string> = {
  pac: 'Perfect authentic (PAC)',
  iac: 'Imperfect authentic (IAC)',
  hc: 'Half (HC)',
  pc: 'Plagal (PC)',
  dc: 'Deceptive (DC)',
};

export const cadenceParamsSchema = z.strictObject({
  types: z.array(z.enum(TYPES)).min(2),
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
});

export type CadenceParams = z.infer<typeof cadenceParamsSchema>;

/** [degree, inversion] for each chord of the phrase. */
type Step = [number, number];

export interface CadenceData {
  type: CadenceType;
  /** For IAC: why it's imperfect. */
  imperfection?: 'soprano' | 'inversion';
  key: KeyContext;
  steps: Step[];
  /** Four voices per chord, bass first. */
  voiced: Pitch[][];
  choices: CadenceType[];
}

function phrase(
  rng: Rng,
  type: CadenceType,
): { steps: Step[]; imperfection?: 'soprano' | 'inversion' } {
  // The chord before V: IV, or ii in first inversion (ii⁶, the book's favourite predominant).
  const pre: Step = pick(rng, [
    [4, 0],
    [2, 1],
  ] as Step[]);
  switch (type) {
    case 'pac':
      return { steps: [[1, 0], pre, [5, 0], [1, 0]] };
    case 'iac': {
      const imperfection = pick(rng, ['soprano', 'inversion'] as const);
      const v: Step = imperfection === 'inversion' ? [5, 1] : [5, 0];
      return { steps: [[1, 0], pre, v, [1, 0]], imperfection };
    }
    case 'hc':
      return { steps: [[1, 0], pick(rng, [pre, [6, 0]] as Step[]), [5, 0]] };
    case 'pc':
      return {
        steps: pick(rng, [
          [
            [1, 0],
            [4, 0],
            [1, 0],
          ],
          [
            [1, 0],
            [6, 0],
            [4, 0],
            [1, 0],
          ],
        ] as Step[][]),
      };
    case 'dc':
      return { steps: [[1, 0], pre, [5, 0], [6, 0]] };
  }
}

/** The note the last chord should have on top, if the cadence type depends on it. */
function topNote(
  k: KeyContext,
  type: CadenceType,
  rng: Rng,
  imperfection?: string,
): PitchName | undefined {
  if (type === 'pac') return k.tonic;
  if (type === 'iac' && imperfection === 'soprano') {
    const tonicChord = diatonicChord(k, 1);
    return pick(rng, tonicChord.tones.slice(1));
  }
  return undefined;
}

function generate(rng: Rng, params: CadenceParams, mode: Mode): Question<CadenceData> {
  const type = pick(rng, params.types);
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const { steps, imperfection } = phrase(rng, type);
  const chords = steps.map(([d, inv]) => diatonicChord(key, d, false, inv));
  let voiced = voiceProgression(chords, topNote(key, type, rng, imperfection));
  // An IAC "by inversion" must not land on the tonic-on-top PAC sound by accident; one "by soprano"
  // must not have the tonic on top. Re-voice towards another top note if needed.
  if (type === 'iac' && imperfection === 'soprano' && sopranoIsTonic(voiced, key)) {
    voiced = voiceProgression(chords, diatonicChord(key, 1).tones[1]);
  }
  const data: CadenceData = {
    type,
    ...(imperfection ? { imperfection } : {}),
    key,
    steps,
    voiced,
    choices: TYPES.filter((t) => params.types.includes(t)),
  };
  return {
    id: `${keyId(key)}-${type}-${steps.map((s) => s.join('.')).join('-')}-${mode}`,
    generator: cadenceGenerator.id,
    mode,
    prompt:
      mode === 'hear'
        ? { text: 'Which cadence ends this phrase?', audio: sound(data) }
        : { text: `In ${formatKey(key)}, which cadence ends this phrase?`, staff: notation(data) },
    input: {
      kind: 'choice',
      options: data.choices.map((t) => ({ id: t, label: LABELS[t] })),
    },
    data,
  };
}

function sopranoIsTonic(voiced: Pitch[][], k: KeyContext): boolean {
  const top = voiced.at(-1)?.at(-1);
  return !!top && top.letter === k.tonic.letter && top.accidental === k.tonic.accidental;
}

function notation(d: CadenceData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: 'grand',
    keySignature: d.key,
    columns: d.voiced.map((chord) => ({ notes: chord.map((pitch) => ({ pitch, mark })) })),
  };
}

function sound(d: CadenceData): number[][] {
  return d.voiced.map((c) => c.map(pitchToMidi));
}

function numerals(d: CadenceData): string {
  return d.steps
    .map(([deg, inv]) => {
      const chord: ChordId = diatonicChord(d.key, deg, false, inv);
      const a = romanNumeral(chord, d.key);
      return a ? romanLabel(a) : '?';
    })
    .join(' – ');
}

/** The key's own labels for I, IV, V and vi (i, iv, V and VI in minor). */
function labels(k: KeyContext): { I: string; IV: string; V: string; vi: string } {
  const at = (deg: number) => {
    const a = romanNumeral(diatonicChord(k, deg), k);
    return a ? romanLabel(a) : '?';
  };
  return { I: at(1), IV: at(4), V: at(5), vi: at(6) };
}

function explain(d: CadenceData): string {
  const top = d.voiced.at(-1)?.at(-1);
  const topName = top ? formatPitchName(top) : '';
  const n = numerals(d);
  const { I, IV, V, vi } = labels(d.key);
  switch (d.type) {
    case 'pac':
      return `${n}: it ends ${V}–${I}, both in root position, with the tonic (${topName}) on top. That's a perfect authentic cadence.`;
    case 'iac':
      return d.imperfection === 'inversion'
        ? `${n}: it ends ${V}–${I}, but ${V} is inverted (its root isn't in the bass), so the authentic cadence is imperfect.`
        : `${n}: it ends ${V}–${I}, but the last chord has ${topName} on top, not the tonic, so the authentic cadence is imperfect.`;
    case 'hc':
      return `${n}: it stops on ${V}, so it sounds unfinished. That's a half cadence.`;
    case 'pc':
      return `${n}: it ends ${IV}–${I} (the "amen" cadence). That's a plagal cadence.`;
    case 'dc':
      return `${n}: ${V} goes to ${vi} instead of ${I}, and the ending is a surprise. That's a deceptive cadence.`;
  }
}

/** A pointer for the commonest mix-ups. */
function tip(want: CadenceType, guess: CadenceType, k: KeyContext): string {
  const { I, V, vi } = labels(k);
  const authentic = new Set<CadenceType>(['pac', 'iac']);
  if (authentic.has(want) && authentic.has(guess))
    return ` To tell PAC from IAC, check the top note of the last chord and the bass of ${V}.`;
  if ((want === 'dc' && authentic.has(guess)) || (guess === 'dc' && authentic.has(want)))
    return ` After ${V}, listen for whether the bass goes home (${I}) or up a step (${vi}).`;
  if (want === 'hc' || guess === 'hc')
    return ` A half cadence ends on ${V}; the others end on ${I} or ${vi}.`;
  return '';
}

function result(
  d: CadenceData,
  correct: boolean,
  message: string,
  guess?: CadenceType,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notation(d, correct ? 'correct' : 'expected'),
      audio: sound(d),
    },
    ...(correct || !guess
      ? {}
      : { confusion: { topic: 'cadence', expected: LABELS[d.type], given: LABELS[guess] } }),
  };
}

function check(q: Question<CadenceData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') {
    throw new Error(`Cadence questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  if (answer.id === d.type) return result(d, true, `Yes. ${explain(d)}`);
  const guess = answer.id as CadenceType;
  const guessName = guess in NAMES ? NAMES[guess] : answer.id;
  return result(
    d,
    false,
    `It's ${NAMES[d.type]}, not ${guessName}. ${explain(d)}${tip(d.type, guess, d.key)}`,
    guess,
  );
}

function solve(q: Question<CadenceData>): Answer {
  return { kind: 'choice', id: q.data.type };
}

export const cadenceGenerator: Generator<CadenceParams, CadenceData> = {
  id: 'cadence',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(cadenceParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'cadence') return null;
    const type = (label: string) => TYPES.find((t) => LABELS[t] === label);
    const pair = confusedPair(type(c.expected), type(c.given));
    return pair ? { ...params, types: pair } : null;
  },
  generate,
  check,
  solve,
};
