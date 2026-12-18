/**
 * Guide tones and voicings (book §31.7, M9a):
 * - read:  a five-note voicing on the grand staff → spread or close, and which guide tone is lower.
 * - hear:  a voicing → spread or close.
 * - write: a progression around the circle of fifths, with its roots and the first chord's 3rd and 7th given →
 *          the other chords' 3rds and 7ths, each moving by step or staying.
 * - play:  the same, root in the left hand and guide tones in the right.
 */
import { z } from 'zod';
import { acceptsSpelling, type JazzChord, makeJazzChord, memberWords } from '../../engine/jazz';
import {
  guideTones,
  jazzVoicings,
  type JazzVoicing,
  type LowGuide,
  voiceJazz,
} from '../../engine/jazzVoicing';
import {
  formatPitchName,
  mod,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
} from '../../engine/pitch';
import { degreeNote, keyFromSignature, type KeyContext } from '../../engine/key';
import { pick, randomInt, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  Notation,
  NotationMark,
  Question,
} from '../framework/types';
import { parseWith, spellLike } from './shared';

/** Progressions around the circle of fifths: [degree, chord type]. Roots fall a 5th each time. */
export const JAZZ_PROGRESSIONS = {
  'ii-V-I': {
    name: 'ii–V–I',
    mode: 'major',
    chords: [
      [2, 'm7'],
      [5, '7'],
      [1, 'Δ7'],
    ],
  },
  'ii-V-i': {
    name: 'minor ii–V–i',
    mode: 'minor',
    chords: [
      [2, 'm7(♭5)'],
      [5, '7'],
      [1, 'm6'],
    ],
  },
  'iii-vi-ii-V-I': {
    name: 'iii–vi–ii–V–I',
    mode: 'major',
    chords: [
      [3, 'm7'],
      [6, 'm7'],
      [2, 'm7'],
      [5, '7'],
      [1, 'Δ7'],
    ],
  },
  dominants: {
    name: 'dominant sevenths around the circle of fifths',
    mode: 'major',
    chords: [
      [3, '7'],
      [6, '7'],
      [2, '7'],
      [5, '7'],
    ],
  },
} as const;

export type JazzProgression = keyof typeof JAZZ_PROGRESSIONS;
const PROGRESSION_IDS = Object.keys(JAZZ_PROGRESSIONS) as [JazzProgression, ...JazzProgression[]];

/** Each chord type with the 9th, 13th or alterations it usually carries: five notes to voice. */
const RICH: Record<string, string> = {
  m7: 'm9',
  '7': '9(13)',
  Δ7: 'Δ9',
  'm7(♭5)': 'm9(♭5)',
  m6: 'm6/9',
};

/** The progression's chords in a key; `rich`, with extensions (and an altered V in minor), for five-note voicings. */
export function progressionChords(id: JazzProgression, k: KeyContext, rich = false): JazzChord[] {
  const altered = rich && JAZZ_PROGRESSIONS[id].mode === 'minor';
  return JAZZ_PROGRESSIONS[id].chords.map(([degree, suffix]) =>
    makeJazzChord(
      degreeNote(k, degree),
      altered && suffix === '7' ? '7(♯9,♯5)' : rich ? (RICH[suffix] ?? suffix) : suffix,
    ),
  );
}

export const jazzVoicingParamsSchema = z.strictObject({
  /** Write and play: which progressions. */
  progressions: z.array(z.enum(PROGRESSION_IDS)).min(1).default(['ii-V-I']),
  /** Read and hear: chord types to voice (each with at least two notes beyond the guide tones). */
  types: z.array(z.string()).min(1).default(['9(13)', 'm9', 'Δ9']),
  maxKeyAccidentals: z.number().int().min(0).max(5).default(1),
});

export type JazzVoicingParams = z.infer<typeof jazzVoicingParamsSchema>;

export interface JazzVoicingData {
  /** Read and hear: one chord; write and play: the progression. */
  chords: JazzChord[];
  /** The voicing asked about, or the guide tones expected. */
  voiced: JazzVoicing[];
  progression?: JazzProgression;
}

const KINDS = [
  { id: 'spread-3rd', label: 'Spread, 3rd below the 7th' },
  { id: 'spread-7th', label: 'Spread, 7th below the 3rd' },
  { id: 'close-3rd', label: 'Close, 3rd lowest in the right hand' },
  { id: 'close-7th', label: 'Close, 7th lowest in the right hand' },
];
const HEARD = [
  { id: 'spread', label: 'Spread' },
  { id: 'close', label: 'Close' },
];

const kindOf = (v: JazzVoicing) => `${v.style}-${v.low}`;
const midisOf = (v: JazzVoicing) => v.notes.map(pitchToMidi);

function columns(voiced: readonly JazzVoicing[], mark?: NotationMark): Notation['columns'] {
  return voiced.map((v) => ({ notes: v.notes.map((pitch) => ({ pitch, mark })) }));
}

/** A chord together, then upwards, then together. */
function broken(v: JazzVoicing): number[][] {
  const midis = midisOf(v);
  return [midis, ...midis.map((m) => [m]), midis];
}

function generate(rng: Rng, params: JazzVoicingParams, mode: Mode): Question<JazzVoicingData> {
  const signature = randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals;
  if (mode === 'read' || mode === 'hear') {
    const k = keyFromSignature(signature, 'major');
    const chord = makeJazzChord(degreeNote(k, 1 + randomInt(rng, 7)), pick(rng, params.types));
    const style = pick(rng, ['spread', 'close'] as const);
    const low = pick(rng, ['3rd', '7th'] as const);
    const voiced = voiceJazz([chord], style, low);
    if (!voiced) throw new Error(`${chord.symbol} has no 3rd and 7th to voice`);
    const [v] = voiced;
    if (!v) throw new Error('nothing voiced');
    return {
      id: `${chord.symbol}-${kindOf(v)}-${mode}`,
      generator: jazzVoicingGenerator.id,
      mode,
      prompt:
        mode === 'read'
          ? {
              text: `${chord.symbol}: which voicing is this?`,
              staff: { clef: 'grand', columns: columns(voiced) },
            }
          : { text: `${chord.symbol}: is this voicing spread or close?`, audio: broken(v) },
      input: { kind: 'choice', options: mode === 'read' ? KINDS : HEARD },
      data: { chords: [chord], voiced },
    };
  }
  const id = pick(rng, params.progressions);
  const progression = JAZZ_PROGRESSIONS[id];
  const k = keyFromSignature(signature, progression.mode);
  const chords = progressionChords(id, k);
  const start: LowGuide = pick(rng, ['3rd', '7th'] as const);
  const voiced = voiceJazz(chords, 'guide', start);
  if (!voiced) throw new Error(`${id} can't be voiced`);
  const symbols = chords.map((c) => c.symbol).join(' – ');
  return {
    id: `${symbols}-${start}-${mode}`,
    generator: jazzVoicingGenerator.id,
    mode,
    prompt: {
      text:
        mode === 'write'
          ? `${symbols}. The roots and the first chord are written. Add the 3rd and 7th of each other chord, moving by step or staying put.`
          : `Play ${symbols}: root in the left hand, 3rd and 7th in the right, moving by step or staying put.`,
    },
    input:
      mode === 'write'
        ? {
            kind: 'staff',
            clef: 'grand',
            given: voiced.map((v, i) => (i === 0 ? v.notes : v.notes.slice(0, 1))),
            maxColumns: voiced.length,
            maxNotesPerColumn: 3,
          }
        : { kind: 'steps', steps: voiced.length, notesPerStep: 3 },
    data: { chords, voiced, progression: id },
  };
}

const guideNames = (chord: JazzChord) => {
  const g = guideTones(chord);
  const name = (i: number | undefined) =>
    i === undefined ? '' : formatPitchName(chord.shown[i] as PitchName);
  return { third: name(g?.third), seventh: name(g?.seventh), g };
};

function checkKind(d: JazzVoicingData, id: string): CheckResult {
  const [v] = d.voiced;
  const [chord] = d.chords;
  if (!v || !chord) throw new Error('no voicing');
  const reading = id.includes('-');
  const want = reading ? kindOf(v) : v.style;
  const correct = id === want;
  const options = reading ? KINDS : HEARD;
  const label = (x: string) => options.find((o) => o.id === x)?.label.toLowerCase() ?? x;
  const { third, seventh } = guideNames(chord);
  const why =
    v.style === 'spread'
      ? `The root, ${v.low === '3rd' ? `3rd (${third}) and 7th (${seventh})` : `7th (${seventh}) and 3rd (${third})`} are at the bottom, with the other notes spaced out above.`
      : `The root is alone at the bottom and the other notes are packed within an octave, the ${v.low} (${v.low === '3rd' ? third : seventh}) lowest.`;
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: ${label(want)}. ${why}`
        : `It's ${label(want)}, not ${label(id)}. ${why}`,
      answer: { clef: 'grand', columns: columns([v], correct ? 'correct' : 'expected') },
      audio: broken(v),
    },
    ...(correct
      ? {}
      : { confusion: { topic: 'jazzVoicing', expected: label(want), given: label(id) } }),
  };
}

/** Every chord: its root lowest, its 3rd and 7th above, and neither moving more than a step. */
function checkGuides(
  d: JazzVoicingData,
  given: readonly (readonly Pitch[])[],
  spelled: boolean,
): CheckResult {
  const faults: string[] = [];
  const sorted = given.map((c) => [...c].sort((a, b) => pitchToMidi(a) - pitchToMidi(b)));
  const marked: { pitch: Pitch; mark: NotationMark }[][] = sorted.map((c) =>
    c.map((pitch) => ({ pitch, mark: 'correct' })),
  );
  d.chords.forEach((chord, n) => {
    const notes = sorted[n] ?? [];
    const { g } = guideNames(chord);
    if (!g) return;
    const wanted = [0, g.third, g.seventh];
    const indexOf = (p: Pitch) =>
      chord.tones.findIndex((t) => pitchClass(t) === mod(pitchToMidi(p), 12));
    notes.forEach((p, i) => {
      const at = indexOf(p);
      const wrong = (text: string) => {
        faults.push(text);
        const cell = marked[n]?.[i];
        if (cell) cell.mark = 'wrong';
      };
      if (!wanted.includes(at))
        wrong(`${chord.symbol}: ${formatPitchName(p)} isn't its root, 3rd or 7th.`);
      else if (spelled && !acceptsSpelling(chord, at, p))
        wrong(
          `${chord.symbol}: write ${formatPitchName(chord.shown[at] as PitchName)}, not ${formatPitchName(p)}.`,
        );
      else if (i === 0 && at !== 0) wrong(`${chord.symbol}: the root should be the lowest note.`);
    });
    const held = new Set(notes.map(indexOf));
    for (const i of wanted) {
      const m = chord.members[i];
      if (!held.has(i) && m)
        faults.push(
          `${chord.symbol}: missing the ${memberWords(m)}, ${formatPitchName(chord.shown[i] as PitchName)}.`,
        );
    }
  });
  // Only once every chord is right does the movement between them mean anything.
  if (faults.length === 0)
    for (let n = 1; n < sorted.length; n++)
      for (const voice of [1, 2]) {
        const [a, b] = [sorted[n - 1]?.[voice], sorted[n]?.[voice]];
        if (!a || !b || Math.abs(pitchToMidi(a) - pitchToMidi(b)) <= 2) continue;
        faults.push(
          `From ${d.chords[n - 1]?.symbol ?? ''} to ${d.chords[n]?.symbol ?? ''}, ${formatPitchName(a)} leaps to ${formatPitchName(b)}. The 3rd of one chord becomes the 7th of the next, or steps down to it.`,
        );
        const cell = marked[n]?.[voice];
        if (cell) cell.mark = 'wrong';
      }
  const correct = faults.length === 0;
  const lines = d.chords
    .map((c) => {
      const { third, seventh } = guideNames(c);
      return `${c.symbol}: ${third} and ${seventh}`;
    })
    .join('; ');
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes.' : faults.slice(0, 3).join(' ')} The guide tones are ${lines}.`,
      answer: { clef: 'grand', columns: columns(d.voiced, correct ? 'correct' : 'expected') },
      given: { clef: 'grand', columns: marked.map((notes) => ({ notes })) },
      audio: d.voiced.map(midisOf),
    },
  };
}

function check(q: Question<JazzVoicingData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkKind(q.data, answer.id);
    case 'staff':
      return checkGuides(q.data, answer.columns, true);
    case 'steps':
      return checkGuides(
        q.data,
        answer.steps.map((step, n) => {
          const chord = q.data.chords[n];
          const like = chord ? jazzVoicings(chord, 'guide').flatMap((v) => v.notes) : [];
          return step.map((m) => spellLike(m, like));
        }),
        false,
      );
    default:
      throw new Error(`Voicing questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<JazzVoicingData>): Answer {
  const { voiced } = q.data;
  if (q.input.kind === 'staff') return { kind: 'staff', columns: voiced.map((v) => v.notes) };
  if (q.input.kind === 'steps') return { kind: 'steps', steps: voiced.map(midisOf) };
  const [v] = voiced;
  if (!v) throw new Error('no voicing');
  return { kind: 'choice', id: q.mode === 'read' ? kindOf(v) : v.style };
}

export const jazzVoicingGenerator: Generator<JazzVoicingParams, JazzVoicingData> = {
  id: 'jazzVoicing',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => {
    const parsed = parseWith(jazzVoicingParamsSchema, params);
    for (const t of parsed.types)
      if (!guideTones(makeJazzChord({ letter: 'C', accidental: 0 }, t)))
        throw new Error(`types: ${t} has no 3rd and 7th`);
    return parsed;
  },
  generate,
  check,
  solve,
};
