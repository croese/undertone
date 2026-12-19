/**
 * Jazz scales and the chords they fit (book §31.9–31.10, M9b), one octave going up:
 * - with `types`, name the scale:  read (staff), hear, write and play a named scale.
 * - with `chords`, match a scale to a chord: read (a chord symbol → a scale that fits), hear (which scale plays over
 *   the chord), write and play (any scale that fits).
 * Seven-note modes must be spelled with one letter each; the others take any spelling of the right notes, since
 * the book has many for each.
 */
import { z } from 'zod';
import { fittingScales, sameNotes, SCALE_INFO, usualScales } from '../../engine/chordScale';
import { describeMembers, makeJazzChord, stackJazzChord } from '../../engine/jazz';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
  parsePitchName,
  type Pitch,
  type PitchName,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../engine/pitch';
import { scale, SCALE_TYPES, scaleIntervals, type ScaleType } from '../../engine/scale';
import { pick, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type Notation,
  type Question,
} from '../framework/types';
import { parseWith, spellLike, withOctaveHint } from './shared';

export const chordScaleParamsSchema = z.strictObject({
  /** The scales asked, or, with `chords`, the ones offered. */
  types: z.array(z.enum(SCALE_TYPES as [ScaleType, ...ScaleType[]])).min(2),
  /** Chord types to match ("Δ7(♯11)"); empty: name the scale. */
  chords: z.array(z.string()).default([]),
  maxRootAccidental: z.number().int().min(0).max(1).default(1),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type ChordScaleParams = z.infer<typeof chordScaleParamsSchema>;

export interface ChordScaleData {
  type: ScaleType;
  clef: Clef;
  /** Tonic to tonic, going up. */
  notes: Pitch[];
  /** The chord's type, when a scale for a chord is asked. */
  chord?: string;
}

const ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'D♭', 'E♭', 'F♯', 'A♭', 'B♭'].map(parsePitchName);
const MAX_CHOICES = 6;
const nameOf = (t: ScaleType) => SCALE_INFO[t].name;

/** "1 2 3 ♯4 5 6 ♭7": the scale's notes against the major scale. */
export function scaleFormula(type: ScaleType): string {
  const sign: Record<string, string> = { m: '♭', d: '♭', A: '♯' };
  return scaleIntervals(type)
    .map((i) => (sign[i.quality] ?? '') + String(i.number))
    .join(' ');
}

const octaveOf = (root: Pitch, type: ScaleType) => [
  ...scale(root, type),
  { ...root, octave: root.octave + 1 },
];

/** A root the scale can be written from without double accidentals. */
const writable = (root: PitchName, type: ScaleType) =>
  scale(root, type).every((p) => Math.abs(p.accidental) < 2);

function place(rng: Rng, root: PitchName, type: ScaleType, clef: Clef): Pitch[] {
  const [low, high] = clefRange(clef);
  const octaves = [1, 2, 3, 4, 5, 6].filter((octave) => {
    const step = staffStep({ ...root, octave });
    return step >= staffStep(low) && step + 7 <= staffStep(high);
  });
  return octaveOf({ ...root, octave: pick(rng, octaves) }, type);
}

function generate(rng: Rng, params: ChordScaleParams, mode: Mode): Question<ChordScaleData> {
  const suffix = params.chords.length > 0 ? pick(rng, params.chords) : undefined;
  const C = { letter: 'C', accidental: 0 } as const;
  const fits = suffix ? fittingScales(makeJazzChord(C, suffix)) : [];
  const type = suffix ? pick(rng, usualScales(makeJazzChord(C, suffix))) : pick(rng, params.types);
  const roots = ROOTS.filter((r) => Math.abs(r.accidental) <= params.maxRootAccidental);
  const root = pick(
    rng,
    roots.filter((r) => writable(r, type)),
  );
  const clef = pick(rng, params.clefs);
  const notes = place(rng, root, type, clef);
  const data: ChordScaleData = { type, clef, notes, ...(suffix ? { chord: suffix } : {}) };
  const wrong = shuffle(
    rng,
    params.types.filter((t) => t !== type && !fits.includes(t)),
  ).slice(0, MAX_CHOICES - 1);
  // In the drill's own order for a fixed set, so an answer is always in the same place.
  const options = params.types
    .filter((t) => t === type || wrong.includes(t))
    .map((t) => ({ id: t, label: nameOf(t) }));
  if (!options.some((o) => o.id === type)) options.push({ id: type, label: nameOf(type) });
  return {
    id: `${formatPitch(notes[0] as Pitch)}-${suffix ?? ''}-${type}-${clef}-${mode}`,
    generator: chordScaleGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input:
      mode === 'write'
        ? {
            kind: 'staff',
            clef,
            given: [[notes[0] as Pitch]],
            maxColumns: 9,
            maxNotesPerColumn: 1,
          }
        : mode === 'play'
          ? {
              kind: 'steps',
              // Scales that fit a chord can have 6, 7 or 8 notes: stop on the top root instead of a count.
              ...(suffix ? { steps: 9, until: notes.at(-1) as Pitch } : { steps: notes.length }),
              notesPerStep: 1,
            }
          : { kind: 'choice', options },
    data,
  };
}

const chordOf = (d: ChordScaleData) => makeJazzChord(d.notes[0] as Pitch, d.chord ?? '');
const chordMidis = (d: ChordScaleData) => stackJazzChord(chordOf(d), 3).map(pitchToMidi);

function staffFor(notes: readonly Pitch[], clef: Clef, mark?: 'correct' | 'expected'): Notation {
  return { clef, columns: notes.map((pitch) => ({ notes: [{ pitch, mark }] })) };
}

/** The scale upwards; for a chord, the chord first. */
const sound = (d: ChordScaleData): number[][] => [
  ...(d.chord ? [chordMidis(d)] : []),
  ...d.notes.map((p) => [pitchToMidi(p)]),
];

function promptFor(d: ChordScaleData, mode: Mode): Question['prompt'] {
  const start = formatPitch(d.notes[0] as Pitch);
  const root = formatPitchName(d.notes[0] as Pitch);
  const count = String(d.notes.length);
  const first = staffFor(d.notes.slice(0, 1), d.clef);
  if (d.chord) {
    const { symbol } = chordOf(d);
    switch (mode) {
      case 'read':
        return {
          text: `Which scale on ${root} fits ${symbol}?`,
          staff: {
            clef: 'treble',
            columns: [{ notes: sorted(chordOf(d)).map((pitch) => ({ pitch })) }],
          },
        };
      case 'hear':
        return { text: `${symbol}, then a scale that fits it. Which scale?`, audio: sound(d) };
      case 'write':
        return {
          text: `Write a scale that fits ${symbol}, going up from ${start} to the next ${root}.`,
        };
      case 'play':
        return {
          text: `Play a scale that fits ${symbol}, going up from ${start}, one note at a time, and end on the next ${root}.`,
          staff: first,
        };
    }
  }
  const name = `${root} ${nameOf(d.type)}`;
  switch (mode) {
    case 'read':
      return { text: 'Which scale is this?', staff: staffFor(d.notes, d.clef) };
    case 'hear':
      return { text: 'Which scale do you hear?', audio: sound(d) };
    case 'write':
      return { text: `Write the ${name} scale going up from ${start} to the next ${root}.` };
    case 'play':
      return {
        text: `Play the ${name} scale going up from ${start} to the next ${root}: ${count} notes, one at a time.`,
        staff: first,
      };
  }
}

const sorted = (chord: ReturnType<typeof makeJazzChord>) =>
  stackJazzChord(chord, 4).sort((a, b) => pitchToMidi(a) - pitchToMidi(b));

/** "Lydian-Dominant is Lydian with a ♭7: 1 2 3 ♯4 5 6 ♭7." */
function explain(type: ScaleType): string {
  const name = nameOf(type);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${SCALE_INFO[type].about} (${scaleFormula(type)}).`;
}

/** Why it fits: the chord's notes are all in it. */
const why = (d: ChordScaleData, type = d.type) =>
  d.chord
    ? `${chordOf(d).symbol} is ${describeMembers(chordOf(d))}; ${formatPitchName(d.notes[0] as Pitch)} ${nameOf(type)} has all of them, with no two half steps in a row. `
    : '';

function checkChoice(d: ChordScaleData, id: string): CheckResult {
  const correct = id === d.type;
  const guess = SCALE_TYPES.find((t) => t === id);
  const right = nameOf(d.type);
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes. ${why(d)}${explain(d.type)}`
        : `It's ${right}, not ${guess ? nameOf(guess) : id}. ${why(d)}${explain(d.type)}${guess ? ` ${explain(guess)}` : ''}`,
      answer: staffFor(d.notes, d.clef, correct ? 'correct' : 'expected'),
      audio: sound(d),
    },
    ...(correct || !guess
      ? {}
      : { confusion: { topic: 'chordScale', expected: right, given: nameOf(guess) } }),
  };
}

/** The scale the notes were heading for: with a chord, any that fits; the closest to what was given. */
function target(d: ChordScaleData, got: readonly Pitch[]): { type: ScaleType; notes: Pitch[] } {
  const root = d.notes[0] as Pitch;
  if (!d.chord) return { type: d.type, notes: d.notes };
  const usual = { type: d.type, notes: d.notes };
  const score = (notes: readonly Pitch[]) =>
    notes.filter((n, i) => got[i] && pitchToMidi(got[i]) === pitchToMidi(n)).length;
  return fittingScales(chordOf(d))
    .map((type) => ({ type, notes: octaveOf(root, type) }))
    .reduce((a, b) => (score(b.notes) > score(a.notes) ? b : a), usual);
}

/** One letter a note: the modes of major and melodic minor. The others have several usual spellings. */
const strictlySpelled = (d: ChordScaleData, type: ScaleType) =>
  !d.chord && scaleIntervals(type).length === 7 && type !== 'altered';

function checkNotes(d: ChordScaleData, got: readonly Pitch[]): CheckResult {
  const { type, notes } = target(d, got);
  const strict = strictlySpelled(d, type);
  const fits = (p: Pitch, i: number) => {
    const want = notes[i];
    return (
      want !== undefined && (strict ? samePitch(p, want) : pitchToMidi(p) === pitchToMidi(want))
    );
  };
  const bad = got.findIndex((p, i) => !fits(p, i));
  const correct = bad < 0 && got.length === notes.length;
  const root = notes[0] as Pitch;
  const name = `${formatPitchName(root)} ${nameOf(type)}`;
  const message = () => {
    if (correct) {
      const heard = d.chord ? `That's ${name}. ${why(d, type)}` : `${name}. `;
      return `Yes. ${heard}${explain(type)}`;
    }
    const want = notes[bad];
    const wrong = got[bad];
    if (want && wrong) {
      const same = pitchToMidi(want) === pitchToMidi(wrong);
      return `Note ${String(bad + 1)} should be ${formatPitch(want)}, not ${formatPitch(wrong)}${same ? ': this scale uses each letter once' : ''}. ${d.chord ? `One scale that fits is ${name}. ` : ''}${explain(type)}`;
    }
    return `${name} has ${String(notes.length)} notes from ${formatPitchName(root)} to ${formatPitchName(root)}; you gave ${String(got.length)}. ${explain(type)}`;
  };
  // Another scale altogether: say which.
  const other =
    !correct && got.length > 5
      ? SCALE_TYPES.find(
          (t) => t !== type && sameNotes(root, t, got) && SCALE_INFO[t].also !== 'major',
        )
      : undefined;
  return {
    correct,
    feedback: {
      message: `${message()}${other ? ` What you gave is ${formatPitchName(root)} ${nameOf(other)}.` : ''}`,
      answer: staffFor(notes, d.clef, correct ? 'correct' : 'expected'),
      given: {
        clef: d.clef,
        columns: got.map((pitch, i) => ({
          notes: [{ pitch, mark: fits(pitch, i) ? 'correct' : 'wrong' }],
        })),
      },
      audio: sound({ ...d, notes }),
    },
    ...(other && !d.chord
      ? { confusion: { topic: 'chordScale', expected: nameOf(type), given: nameOf(other) } }
      : {}),
  };
}

function check(q: Question<ChordScaleData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice':
      return checkChoice(d, answer.id);
    case 'staff':
      return checkNotes(d, answer.columns.flat());
    case 'steps': {
      const midis = answer.steps.flat();
      const like = target(
        d,
        midis.map((m) => spellLike(m, d.notes)),
      ).notes;
      return withOctaveHint(
        checkNotes(
          d,
          midis.map((m, i) => spellLike(m, like[i] ? [like[i]] : like)),
        ),
        like.map(pitchToMidi),
        midis,
      );
    }
    default:
      throw new Error(`Scale questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ChordScaleData>): Answer {
  const { notes, type } = q.data;
  if (q.input.kind === 'staff') return { kind: 'staff', columns: notes.map((p) => [p]) };
  if (q.input.kind === 'steps') return { kind: 'steps', steps: notes.map((p) => [pitchToMidi(p)]) };
  return { kind: 'choice', id: type };
}

export const chordScaleGenerator: Generator<ChordScaleParams, ChordScaleData> = {
  id: 'chordScale',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => {
    const p = parseWith(chordScaleParamsSchema, params);
    for (const s of p.chords)
      if (usualScales(makeJazzChord(parsePitchName('C'), s)).length === 0)
        throw new Error(`no scale fits ${s}`);
    return p;
  },
  focus: (params, c) => {
    if (c.topic !== 'chordScale') return null;
    const type = (label: string) => params.types.find((t) => nameOf(t) === label);
    const pair = confusedPair(type(c.expected), type(c.given));
    return pair && { ...params, types: pair, chords: [] };
  },
  generate,
  check,
  solve,
};
