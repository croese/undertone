/**
 * Major and minor scales (book ch. 2.3–2.4, 3.1–3.2), one octave going up:
 * - read:  a scale on the staff → which type (major, natural / harmonic / melodic minor).
 * - hear:  a scale plays → which type.
 * - write: "Write the D harmonic minor scale going up from D4" → the other seven notes on the staff.
 * - play:  play the scale going up from the given tonic, one note at a time.
 * Melodic minor is the ascending form; going down it's the natural minor (explained in feedback). With `direction: 'down'`,
 * read and hear give the scale up and then down, as coming down alone melodic and natural minor are the same, and write
 * and play ask for the eight notes from the top.
 */
import { z } from 'zod';
import { intervalBetween } from '../../engine/interval';
import { formatKey, key, keySignature, type Mode as KeyMode } from '../../engine/key';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  accidentalSymbol,
  formatPitch,
  formatPitchName,
  type Pitch,
  type PitchName,
  pitchNameFromFifths,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../engine/pitch';
import { melodicMinorDescending, scale } from '../../engine/scale';
import { pick, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Confusion,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import { confusedPair } from '../framework/types';
import { parseWith, spellLike, withOctaveHint } from './shared';

const TYPES = ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'] as const;
type BasicScale = (typeof TYPES)[number];

const TYPE_NAMES: Record<BasicScale, string> = {
  major: 'major',
  naturalMinor: 'natural minor',
  harmonicMinor: 'harmonic minor',
  melodicMinor: 'melodic minor',
};

export const scaleParamsSchema = z.strictObject({
  types: z.array(z.enum(TYPES)).min(1),
  /** Largest key signature of the scale's key (major or minor), e.g. 2 = up to two sharps or flats. */
  maxAccidentals: z.number().int().min(0).max(7).default(4),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  /** `down`: up and then down (read, hear), or only down (write, play). */
  direction: z.enum(['up', 'down']).default('up'),
});

export type ScaleParams = z.infer<typeof scaleParamsSchema>;

export interface ScaleData {
  type: BasicScale;
  clef: Clef;
  /** Eight notes, tonic to tonic; or fifteen, up and down again (`direction: 'down'` in read and hear). */
  notes: Pitch[];
  /** The scale comes down: `notes` ends (write and play: starts) with the way down. */
  down: boolean;
  /** The scale types offered as answers (read and hear). */
  choices: BasicScale[];
}

function keyMode(type: BasicScale): KeyMode {
  return type === 'major' ? 'major' : 'minor';
}

function tonicsFor(type: BasicScale, maxAccidentals: number): PitchName[] {
  const out: PitchName[] = [];
  for (let count = -maxAccidentals; count <= maxAccidentals; count++) {
    out.push(pitchNameFromFifths(count + (keyMode(type) === 'minor' ? 3 : 0)));
  }
  return out;
}

function generate(rng: Rng, params: ScaleParams, mode: Mode): Question<ScaleData> {
  const type = pick(rng, params.types);
  const tonic = pick(rng, tonicsFor(type, params.maxAccidentals));
  const clef = pick(rng, params.clefs);
  const [low, high] = clefRange(clef);
  const octaves = [1, 2, 3, 4, 5, 6].filter((octave) => {
    const step = staffStep({ ...tonic, octave });
    return step >= staffStep(low) && step + 7 <= staffStep(high);
  });
  const start: Pitch = { ...tonic, octave: pick(rng, octaves) };
  const top: Pitch = { ...start, octave: start.octave + 1 };
  const up = [...scale(start, type), top];
  const down = params.direction === 'down';
  let notes = up;
  if (down) {
    const descent =
      type === 'melodicMinor' ? melodicMinorDescending(start) : scale(start, type).reverse();
    notes = mode === 'read' || mode === 'hear' ? [...up, ...descent] : [top, ...descent];
  }
  const data: ScaleData = { type, clef, notes, down, choices: params.types };
  const name = `${formatPitchName(tonic)} ${TYPE_NAMES[type]}`;
  return {
    id: `${name}-${formatPitch(start)}-${clef}-${mode}${down ? '-down' : ''}`,
    generator: scaleGenerator.id,
    mode,
    prompt: promptFor(data, mode, name),
    input: inputFor(data, mode),
    data,
  };
}

function notation(d: ScaleData, marks?: (i: number) => 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    columns: d.notes.map((pitch, i) => ({ notes: [{ pitch, mark: marks?.(i) }] })),
  };
}

function audio(d: ScaleData): number[][] {
  return d.notes.map((p) => [pitchToMidi(p)]);
}

function promptFor(d: ScaleData, mode: Mode, name: string): Question['prompt'] {
  const start = formatPitch(d.notes[0] as Pitch);
  const way = d.down ? 'down' : 'up';
  switch (mode) {
    case 'read':
      return { text: 'Which scale is this?', staff: notation(d) };
    case 'hear':
      return { text: 'Which scale do you hear?', audio: audio(d) };
    case 'write':
      return { text: `Write the ${name} scale going ${way} from ${start}.` };
    case 'play':
      return {
        text: `Play the ${name} scale going ${way} from ${start}, one note at a time.`,
        staff: { clef: d.clef, columns: [{ notes: [{ pitch: d.notes[0] as Pitch }] }] },
      };
  }
}

function inputFor(d: ScaleData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
    case 'hear':
      return {
        kind: 'choice',
        options: d.choices.map((t) => ({ id: t, label: TYPE_NAMES[t] })),
      };
    case 'write':
      return {
        kind: 'staff',
        clef: d.clef,
        given: [[d.notes[0] as Pitch]],
        maxColumns: 8,
        maxNotesPerColumn: 1,
      };
    case 'play':
      return { kind: 'steps', steps: 8, notesPerStep: 1 };
  }
}

/** Whole and half steps between the notes: "W W H W W W H". */
export function stepsOf(notes: readonly Pitch[]): string {
  const labels: Record<string, string> = { m2: 'H', M2: 'W', A2: 'W+H' };
  return notes
    .slice(1)
    .map((n, i) => {
      const iv = intervalBetween(notes[i] as Pitch, n);
      const name = iv.quality + String(iv.number);
      return labels[name] ?? name;
    })
    .join(' ');
}

/** "The key signature of d minor has B♭" (or "The key of C major has no sharps or flats"). */
function signatureText(d: ScaleData): string {
  const k = key(d.notes[0] as Pitch, keyMode(d.type));
  const sig = keySignature(k);
  return sig.count === 0
    ? `The key of ${formatKey(k)} has no sharps or flats`
    : `The key signature of ${formatKey(k)} has ${sig.accidentals.map(formatPitchName).join(' ')}`;
}

/** Why a scale has the accidentals it has. */
function explainType(d: ScaleData): string {
  const sigText = signatureText(d);
  switch (d.type) {
    case 'major':
    case 'naturalMinor':
      return `${sigText}.`;
    case 'harmonicMinor':
      return `${sigText}; harmonic minor raises the 7th note (the leading tone)${d.down ? ', going down as well as up' : ''}.`;
    case 'melodicMinor':
      if (d.down)
        return `${sigText}; melodic minor raises the 6th and 7th only going up, so coming down it's the natural minor.`;
      return `${sigText}; melodic minor raises the 6th and 7th going up (and is the natural minor coming down).`;
  }
}

function result(
  d: ScaleData,
  correct: boolean,
  message: string,
  extra: Partial<CheckResult['feedback']> = {},
  confusion?: Confusion,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notation(d, () => (correct ? 'correct' : 'expected')),
      audio: audio(d),
      ...extra,
    },
    ...(correct || !confusion ? {} : { confusion }),
  };
}

function checkChoice(d: ScaleData, id: string): CheckResult {
  const pattern = d.down
    ? `Its steps: ${stepsOf(d.notes.slice(0, 8))} going up, ${stepsOf(d.notes.slice(7))} coming down.`
    : `Its steps: ${stepsOf(d.notes)}.`;
  if (id === d.type) return result(d, true, `Yes: ${TYPE_NAMES[d.type]}. ${pattern}`);
  const guess = id in TYPE_NAMES ? TYPE_NAMES[id as BasicScale] : id;
  return result(
    d,
    false,
    `It's ${TYPE_NAMES[d.type]}, not ${guess}. ${pattern} ${hearingTip(d.type, d.down)}`,
    {},
    { topic: 'scale', expected: TYPE_NAMES[d.type], given: guess },
  );
}

function hearingTip(type: BasicScale, down: boolean): string {
  switch (type) {
    case 'major':
      return 'Major has a major 3rd above the tonic (bright).';
    case 'naturalMinor':
      return 'Natural minor has a minor 3rd and a whole step from the 7th back to the tonic.';
    case 'harmonicMinor':
      return 'Harmonic minor has the wide step (W+H) between the 6th and 7th notes.';
    case 'melodicMinor':
      return `Melodic minor starts minor (minor 3rd) and ends like major (raised 6th and 7th)${down ? ', then comes down as the natural minor' : ''}.`;
  }
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

/** Explain the first note that differs from the expected one. */
function explainNote(d: ScaleData, i: number, got: Pitch): string {
  const want = d.notes[i] as Pitch;
  const degree = i === 0 || i === 7 ? 1 : d.down ? 8 - i : i + 1;
  let which = `Note ${i + 1}`;
  if (i === 7) which = d.down ? 'The last note' : 'The top note';
  // Counting from the top, the 2nd note written is the scale's 7th: say both.
  else if (d.down && i > 0) which += ` (the ${ORDINAL[degree] ?? ''} of the scale)`;
  const wantName = formatPitch(want);
  if (got.letter !== want.letter) {
    const prev = d.notes[i - 1];
    return `${which} should be ${wantName}: a scale uses each letter once, in order${prev ? ` (after ${prev.letter} comes ${want.letter})` : ''}.`;
  }
  if (got.accidental !== want.accidental) {
    const melodicDegree = d.type === 'melodicMinor' && (degree === 6 || degree === 7);
    const raised = (d.type === 'harmonicMinor' && degree === 7) || (melodicDegree && !d.down);
    let reason = signatureText(d).replace(/^The/, 'the');
    if (raised) reason = `${TYPE_NAMES[d.type]} raises the ${ORDINAL[degree] ?? ''} note`;
    else if (melodicDegree && got.accidental > want.accidental)
      reason = `melodic minor raises the ${ORDINAL[degree] ?? ''} only going up; coming down it's the natural minor`;
    return `${which} should be ${want.letter}${accidentalSymbol(want.accidental) || '♮'}, not ${formatPitch(got)}: ${reason}.`;
  }
  return `${which} should be ${wantName}, not ${formatPitch(got)}: keep going ${d.down ? 'down' : 'up'}.`;
}

function checkSequence(d: ScaleData, got: readonly Pitch[], mode: Mode): CheckResult {
  const given: Notation = {
    clef: d.clef,
    columns: got.map((pitch, i) => ({
      notes: [{ pitch, mark: d.notes[i] && samePitch(pitch, d.notes[i]) ? 'correct' : 'wrong' }],
    })),
  };
  const bad = got.findIndex((p, i) => !d.notes[i] || !samePitch(p, d.notes[i]));
  const name = `${formatPitchName(d.notes[0] as Pitch)} ${TYPE_NAMES[d.type]}`;
  if (bad === -1 && got.length === d.notes.length) {
    return result(d, true, `Yes: the ${name} scale. ${explainType(d)}`, { given });
  }
  if (bad >= 0 && bad < d.notes.length) {
    const why = explainNote(d, bad, got[bad] as Pitch);
    return result(
      d,
      false,
      why,
      { given },
      {
        topic: `scale:${d.type}`,
        expected: formatPitch(d.notes[bad] as Pitch),
        given: formatPitch(got[bad] as Pitch),
      },
    );
  }
  const verb = mode === 'play' ? 'played' : 'wrote';
  return result(
    d,
    false,
    `The scale has 8 notes, tonic to tonic; you ${verb} ${got.length}. ${explainType(d)}`,
    { given },
  );
}

function check(q: Question<ScaleData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice':
      return checkChoice(d, answer.id);
    case 'staff':
      return checkSequence(d, answer.columns.flat(), q.mode);
    case 'steps': {
      // Each played note spelled like the expected note at its place (pitch is what's checked).
      const played = answer.steps
        .flat()
        .map((m, i) => spellLike(m, d.notes[i] ? [d.notes[i]] : d.notes));
      return withOctaveHint(
        checkSequence(d, played, q.mode),
        d.notes.map(pitchToMidi),
        answer.steps.flat(),
      );
    }
    default:
      throw new Error(`Scale questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ScaleData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: d.notes.map((p) => [p]) };
    case 'steps':
      return { kind: 'steps', steps: d.notes.map((p) => [pitchToMidi(p)]) };
    default:
      return { kind: 'choice', id: d.type };
  }
}

export const scaleGenerator: Generator<ScaleParams, ScaleData> = {
  id: 'scale',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(scaleParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'scale') return null;
    const type = (label: string) => TYPES.find((t) => TYPE_NAMES[t] === label);
    const pair = confusedPair(type(c.expected), type(c.given));
    return pair ? { ...params, types: pair } : null;
  },
  generate,
  check,
  solve,
};
