/**
 * Jazz chords (book ch. 31.1–31.6, M9a), from the list in §31.4; the root is always in the bass:
 * - read:  a chord stacked on the staff, spelled as the book prints it → its symbol.
 * - hear:  a chord (together, note by note, together) → its type.
 * - write: "Write E♭9(♯11)" → its notes on the staff; either usual spelling of an altered note is right.
 * - play:  the same on a keyboard, in any octave or voicing with the root lowest.
 */
import { z } from 'zod';
import {
  acceptsSpelling,
  describeMembers,
  familyOf,
  identifyJazz,
  type JazzChord,
  JAZZ_SUFFIXES,
  makeJazzChord,
  memberName,
  memberWords,
  stackJazzChord,
} from '../../engine/jazz';
import { CLEFS, type Clef, staffPosition } from '../../engine/notation';
import {
  formatPitchName,
  mod,
  parsePitchName,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
} from '../../engine/pitch';
import { pick, type Rng, shuffle } from '../framework/rng';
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
import { parseWith, spellLike } from './shared';

export const jazzChordParamsSchema = z.strictObject({
  /** Chord types as in §31.4, without the root: "m9", "7(♯9)". */
  types: z
    .array(z.string().refine((s) => JAZZ_SUFFIXES.includes(s), 'not a chord type of §31.4'))
    .min(2),
  /** Largest accidental on the root (0 = natural roots). */
  maxRootAccidental: z.number().int().min(0).max(1).default(1),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type JazzChordParams = z.infer<typeof jazzChordParamsSchema>;

export interface JazzChordData {
  root: PitchName;
  suffix: string;
  clef: Clef;
  /** Chord types offered (read, hear). */
  choices: string[];
}

/** Roots that lead sheets use: no C♭, E♯ or D♯. */
const ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'D♭', 'E♭', 'F♯', 'G♭', 'A♭', 'B♭', 'C♯'].map(
  parsePitchName,
);
const MAX_CHOICES = 6;

/** The chord stacked over its root, in the octave that sits best on the staff, lowest first. */
function placed(chord: JazzChord, clef: Clef): Pitch[] {
  let best: Pitch[] = [];
  let bestScore = Infinity;
  for (let octave = 1; octave <= 5; octave++) {
    const notes = stackJazzChord(chord, octave).sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
    const positions = notes.map((p) => staffPosition(p, clef));
    const score = Math.abs(Math.min(...positions) + Math.max(...positions));
    if (score < bestScore) [best, bestScore] = [notes, score];
  }
  return best;
}

const chordOf = (d: JazzChordData) => makeJazzChord(d.root, d.suffix);

/** Other types to offer: the same family first, since those are the ones to tell apart. */
function choices(rng: Rng, types: readonly string[], suffix: string): string[] {
  const others = shuffle(
    rng,
    types.filter((t) => t !== suffix),
  ).sort(
    (a, b) => Number(familyOf(b) === familyOf(suffix)) - Number(familyOf(a) === familyOf(suffix)),
  );
  // At most half from the family, so the answer isn't always "one of the altered ones".
  const near = others.slice(0, 3);
  const rest = shuffle(rng, others.slice(3)).slice(0, MAX_CHOICES - 1 - near.length);
  return shuffle(rng, [suffix, ...near, ...rest]);
}

function generate(rng: Rng, params: JazzChordParams, mode: Mode): Question<JazzChordData> {
  const suffix = pick(rng, params.types);
  const root = pick(
    rng,
    ROOTS.filter((r) => Math.abs(r.accidental) <= params.maxRootAccidental),
  );
  const clef = pick(rng, params.clefs);
  const data: JazzChordData = { root, suffix, clef, choices: choices(rng, params.types, suffix) };
  const chord = chordOf(data);
  const base = {
    id: `${chord.symbol}-${clef}-${mode}`,
    generator: jazzChordGenerator.id,
    mode,
    data,
  };
  const options = data.choices.map((id) => ({
    id,
    label: mode === 'read' ? formatPitchName(root) + id : id,
  }));
  switch (mode) {
    case 'read':
      return {
        ...base,
        prompt: {
          text: 'Which chord symbol fits? The lowest note is the root.',
          staff: shown(data),
        },
        input: { kind: 'choice', options },
      };
    case 'hear':
      return {
        ...base,
        prompt: {
          text: 'What type of chord do you hear? Its root is the lowest note.',
          audio: sound(data),
        },
        input: { kind: 'choice', options },
      };
    case 'write':
      return {
        ...base,
        prompt: {
          text: `Write ${chord.symbol} (${clef} clef): every note of the chord, root lowest.`,
        },
        input: {
          kind: 'staff',
          clef,
          given: [],
          maxColumns: 1,
          maxNotesPerColumn: chord.members.length + 1,
        },
      };
    case 'play':
      return {
        ...base,
        prompt: {
          text: `Play ${chord.symbol}: all ${String(chord.members.length)} notes, root lowest, the rest in any order.`,
        },
        input: { kind: 'notes', count: chord.members.length },
      };
  }
}

function shown(d: JazzChordData, mark?: NotationMark): Notation {
  return {
    clef: d.clef,
    columns: [{ notes: placed(chordOf(d), d.clef).map((pitch) => ({ pitch, mark })) }],
  };
}

/** Together, then upwards, then together again. */
function sound(d: JazzChordData): number[][] {
  const midis = placed(chordOf(d), d.clef).map(pitchToMidi);
  return [midis, ...midis.map((m) => [m]), midis];
}

/** What the symbol means, and the spelling or numbering rule it's an example of. */
export function explainJazz(chord: JazzChord): string {
  const has = (name: string) => chord.members.some((m) => memberName(m) === name);
  const notes: string[] = [`${chord.symbol} is ${describeMembers(chord)}.`];
  const tones = (name: string) => {
    const i = chord.members.findIndex((m) => memberName(m) === name);
    const [rule, usual] = [chord.tones[i], chord.shown[i]].map((p) =>
      p ? formatPitchName(p) : '',
    );
    return rule !== usual ? { rule, usual } : null;
  };
  const nine = tones('♯9');
  const five = tones('♯5');
  if (chord.suffix.includes('sus')) notes.push('“Sus” puts the 4th where the 3rd would be.');
  if (chord.suffix.includes('Δ'))
    notes.push(
      'The Δ makes the 7th major; the numbers above it come from the major scale as usual.',
    );
  if (chord.suffix.startsWith('(add') || chord.suffix.startsWith('m(add'))
    notes.push('“Add 9” means there is no 7th.');
  if (/^m?6/.test(chord.suffix)) notes.push('It’s a 6, not a 13, because there is no 7th.');
  if (has('♯11') && has('5'))
    notes.push('With the plain 5th there too, the raised 4th is a ♯11, not a ♭5.');
  if (nine) notes.push(`The ♯9 is usually written ${nine.usual}, a ♭10, rather than ${nine.rule}.`);
  if (five)
    notes.push(
      `The ♯5 is usually written ${five.usual} rather than ${five.rule}, to agree with the 7th.`,
    );
  return notes.join(' ');
}

/** What tells two chord types apart: "C9 has a 9 where C7(♭9) has a ♭9". */
function difference(right: JazzChord, guess: JazzChord): string {
  const [r, g] = [right, guess].map((c) => c.members.map(memberName));
  const only = (a: string[] = [], b: string[] = []) => a.filter((m) => !b.includes(m));
  const list = (ms: string[]) => (ms.length > 0 ? `has ${ms.join(' and ')}` : 'adds nothing');
  const [mine, theirs] = [only(r, g), only(g, r)];
  if (theirs.length === 0) return `${right.symbol} also has ${mine.join(' and ')}.`;
  if (mine.length === 0) return `${guess.symbol} would also have ${theirs.join(' and ')}.`;
  return `${right.symbol} ${list(mine)} where ${guess.symbol} ${list(theirs)}.`;
}

function checkChoice(d: JazzChordData, id: string): CheckResult {
  const chord = chordOf(d);
  const correct = id === d.suffix;
  const guess = makeJazzChord(d.root, id);
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes. ${explainJazz(chord)}`
        : `It's ${chord.symbol}, not ${guess.symbol}. ${difference(chord, guess)} ${explainJazz(chord)}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: sound(d),
    },
    ...(correct ? {} : { confusion: { topic: 'jazzChord', expected: d.suffix, given: id } }),
  };
}

/** Check written (spelled) or played notes. `spelled` false: only the keys count. */
function checkNotes(d: JazzChordData, given: readonly Pitch[], spelled: boolean): CheckResult {
  const chord = chordOf(d);
  const notes = [...given].sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
  const memberOf = (p: Pitch) =>
    chord.tones.findIndex((t) => pitchClass(t) === mod(pitchToMidi(p), 12));
  const name = (p: Pitch) => formatPitchName(p);
  const faults: string[] = [];
  const marks = notes.map((p): NotationMark => {
    const i = memberOf(p);
    if (i < 0) {
      faults.push(`${name(p)} isn't in the chord.`);
      return 'wrong';
    }
    if (spelled && !acceptsSpelling(chord, i, p)) {
      const m = chord.members[i];
      faults.push(
        `${name(p)} sounds right, but the ${m ? memberWords(m) : 'note'} is written ${formatPitchName(chord.shown[i] as PitchName)}.`,
      );
      return 'wrong';
    }
    return 'correct';
  });
  const held = new Set(notes.map(memberOf));
  const missing = chord.members.flatMap((m, i) =>
    held.has(i) ? [] : [`the ${memberWords(m)}, ${formatPitchName(chord.shown[i] as PitchName)}`],
  );
  if (missing.length > 0) faults.push(`Missing: ${missing.join('; ')}.`);
  const low = notes[0];
  if (low && held.has(0) && memberOf(low) > 0)
    faults.push(`The root, ${formatPitchName(chord.root)}, should be the lowest note.`);
  const correct = faults.length === 0;
  const read = correct
    ? undefined
    : identifyJazz(notes.map(pitchToMidi)).find(
        (r) =>
          pitchClass(r.chord.root) === pitchClass(chord.root) &&
          r.missing.length === 0 &&
          r.chord.suffix !== d.suffix &&
          JAZZ_SUFFIXES.includes(r.chord.suffix),
      )?.chord;
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes. ${explainJazz(chord)}`
        : `${faults.join(' ')}${read ? ` That's ${read.symbol}.` : ''} ${explainJazz(chord)}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      given: {
        clef: spelled ? d.clef : 'grand',
        columns: [{ notes: notes.map((pitch, i) => ({ pitch, mark: marks[i] })) }],
      },
      audio: sound(d),
    },
    ...(read ? { confusion: { topic: 'jazzChord', expected: d.suffix, given: read.suffix } } : {}),
  };
}

function check(q: Question<JazzChordData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'staff':
      return checkNotes(q.data, answer.columns.flat(), true);
    case 'notes': {
      const like = placed(chordOf(q.data), q.data.clef);
      return checkNotes(
        q.data,
        answer.midis.map((m) => {
          const same = like.find((p) => mod(pitchToMidi(p) - m, 12) === 0);
          return same
            ? { ...same, octave: same.octave + (m - pitchToMidi(same)) / 12 }
            : spellLike(m, like);
        }),
        false,
      );
    }
    default:
      throw new Error(`Jazz chord questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<JazzChordData>): Answer {
  const notes = placed(chordOf(q.data), q.data.clef);
  if (q.input.kind === 'staff') return { kind: 'staff', columns: [notes] };
  if (q.input.kind === 'notes') return { kind: 'notes', midis: notes.map(pitchToMidi) };
  return { kind: 'choice', id: q.data.suffix };
}

export const jazzChordGenerator: Generator<JazzChordParams, JazzChordData> = {
  id: 'jazzChord',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(jazzChordParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'jazzChord') return null;
    const known = (s: string) => JAZZ_SUFFIXES.find((x) => x === s);
    const pair = confusedPair(known(c.expected), known(c.given));
    return pair && { ...params, types: pair };
  },
  generate,
  check,
  solve,
};
