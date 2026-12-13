/**
 * Single notes on a staff (book ch. 1): reading fluency in all four clefs.
 * - read, ask "name":     a note on the staff → its letter name (buttons, or type the letter).
 * - read, ask "register": a note on the staff → which octave (C3, C4, C5…; middle C = C4).
 * - write:                "Write F♯4" → put it on the staff.
 * - play:                 a note on the staff → play it on a keyboard (the exact key).
 * Drills set a target time per tier: slow right answers count half (DECISIONS.md, M2b).
 */
import { z } from 'zod';
import { CLEFS, type Clef, LEDGER_LIMIT, pitchAtPosition } from '../../engine/notation';
import {
  accidentalSymbol,
  formatPitch,
  formatPitchName,
  LETTERS,
  type Pitch,
  pitchToMidi,
  samePitch,
  samePitchName,
} from '../../engine/pitch';
import { pick, randomInt, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  ChoiceOption,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import { parseWith, spellLike, whereOnStaff, withOctaveHint } from './shared';

export const noteParamsSchema = z.strictObject({
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  /** Most ledger lines above or below the staff (0 = notes on the staff only). */
  ledgerLines: z.number().int().min(0).max(LEDGER_LIMIT).default(0),
  /** Largest accidental (0 = naturals only, 1 = sharps and flats, 2 = also double). */
  maxAccidental: z.number().int().min(0).max(2).default(0),
  /** Read mode: name the letter, or the octave ("register", C4 = middle C). */
  ask: z.enum(['name', 'register']).default('name'),
});

export type NoteParams = z.infer<typeof noteParamsSchema>;

export interface NoteData {
  pitch: Pitch;
  clef: Clef;
  ask: 'name' | 'register';
}

const ACCIDENTAL_WORDS: Record<number, string> = {
  [-2]: ' double flat',
  [-1]: ' flat',
  0: '',
  1: ' sharp',
  2: ' double sharp',
};

function generate(rng: Rng, params: NoteParams, mode: Mode): Question<NoteData> {
  const clef = pick(rng, params.clefs);
  const reach = 4 + 2 * params.ledgerLines;
  const position = randomInt(rng, 2 * reach + 1) - reach;
  // Half the notes natural when accidentals are allowed, so naturals are still practised.
  const accidental =
    params.maxAccidental === 0 || rng.next() < 0.5
      ? 0
      : pick(
          rng,
          [-2, -1, 1, 2].filter((a) => Math.abs(a) <= params.maxAccidental),
        );
  const pitch: Pitch = { ...pitchAtPosition(position, clef), accidental };
  const data: NoteData = { pitch, clef, ask: params.ask };
  return {
    id: `${formatPitch(pitch)}-${clef}-${mode}-${params.ask}`,
    generator: noteGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: NoteData): Notation {
  return { clef: d.clef, columns: [{ notes: [{ pitch: d.pitch }] }] };
}

function promptFor(d: NoteData, mode: Mode): Question['prompt'] {
  switch (mode) {
    case 'write':
      return { text: `Write ${formatPitch(d.pitch)} on the ${d.clef} staff.` };
    case 'play':
      return { text: 'Play this note.', staff: shown(d) };
    default:
      return {
        text:
          d.ask === 'register'
            ? 'Which octave is this note in?'
            : 'Name this note (or press its letter key).',
        staff: shown(d),
      };
  }
}

function registerOptions(d: NoteData): ChoiceOption[] {
  return [-1, 0, 1].map((shift) => {
    const p = { ...d.pitch, octave: d.pitch.octave + shift };
    return { id: String(p.octave), label: formatPitch(p) };
  });
}

function nameOptions(d: NoteData): ChoiceOption[] {
  // Every option carries the note's accidental: the skill is reading the line or space.
  return LETTERS.map((letter) => ({
    id: letter,
    label: letter + accidentalSymbol(d.pitch.accidental),
    longLabel: letter + (ACCIDENTAL_WORDS[d.pitch.accidental] ?? ''),
    key: letter.toLowerCase(),
  }));
}

function inputFor(d: NoteData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'write':
      return { kind: 'staff', clef: d.clef, given: [], maxColumns: 1, maxNotesPerColumn: 1 };
    case 'play':
      return { kind: 'notes', count: 1 };
    default:
      return {
        kind: 'choice',
        options: d.ask === 'register' ? registerOptions(d) : nameOptions(d),
      };
  }
}

function result(
  d: NoteData,
  correct: boolean,
  message: string,
  given?: Pitch,
  confusion?: string,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: {
        clef: d.clef,
        columns: [{ notes: [{ pitch: d.pitch, mark: correct ? 'correct' : 'expected' }] }],
      },
      ...(given && !correct
        ? {
            given: {
              clef: d.clef,
              columns: [{ notes: [{ pitch: given, mark: 'wrong' as const }] }],
            },
          }
        : {}),
      audio: [[pitchToMidi(d.pitch)]],
    },
    ...(correct || confusion === undefined
      ? {}
      : {
          confusion: { topic: `note:${d.clef}`, expected: formatPitch(d.pitch), given: confusion },
        }),
  };
}

const MIDDLE_C = 'Octave numbers change at C, and middle C is C4.';

function checkChoice(d: NoteData, id: string): CheckResult {
  const name = formatPitch(d.pitch);
  if (d.ask === 'register') {
    if (id === String(d.pitch.octave)) return result(d, true, `Yes: ${name}.`);
    const guess = { ...d.pitch, octave: Number(id) };
    return result(
      d,
      false,
      `It's ${name}, not ${formatPitch(guess)}. ${MIDDLE_C}`,
      undefined,
      formatPitch(guess),
    );
  }
  const where = whereOnStaff(d.pitch, d.clef);
  if (id === d.pitch.letter) return result(d, true, `Yes: ${name}, on ${where}.`);
  const guess = id + accidentalSymbol(d.pitch.accidental);
  return result(
    d,
    false,
    `It's ${formatPitchName(d.pitch)}, not ${guess}: it's on ${where}.`,
    undefined,
    guess,
  );
}

function checkStaff(d: NoteData, columns: Pitch[][]): CheckResult {
  const written = columns.flat();
  const name = formatPitch(d.pitch);
  if (written.length !== 1) {
    return result(
      d,
      false,
      written.length === 0 ? `Write ${name} on the staff.` : `Write just one note: ${name}.`,
    );
  }
  const w = written[0] as Pitch;
  const wName = formatPitch(w);
  if (samePitch(w, d.pitch)) return result(d, true, `Yes: ${name}.`, w);
  let why: string;
  if (samePitchName(w, d.pitch)) {
    why = `${wName} is an octave ${w.octave > d.pitch.octave ? 'too high' : 'too low'}. ${MIDDLE_C}`;
  } else if (pitchToMidi(w) === pitchToMidi(d.pitch)) {
    why = `${wName} sounds the same, but it's written with the letter ${w.letter}; write it with ${d.pitch.letter}.`;
  } else if (w.letter === d.pitch.letter && w.octave === d.pitch.octave) {
    why = `Right line or space, wrong accidental: ${wName} instead of ${name}.`;
  } else {
    why = `${wName} is on ${whereOnStaff(w, d.clef)}. ${name} goes on ${whereOnStaff(d.pitch, d.clef)}.`;
  }
  return result(d, false, why, w, wName);
}

function checkNotes(d: NoteData, midis: number[]): CheckResult {
  const target = pitchToMidi(d.pitch);
  const name = formatPitch(d.pitch);
  const played = [...new Set(midis)];
  if (played.length === 1 && played[0] === target) return result(d, true, `Yes: ${name}.`);
  const first = played[0];
  if (played.length !== 1 || first === undefined) {
    return result(d, false, `Play just one note: ${name}.`);
  }
  const p = spellLike(first, [d.pitch]);
  const pName = formatPitch(p);
  const diff = first - target;
  const why =
    diff % 12 === 0
      ? `Right note, wrong octave: you played ${pName}. ${MIDDLE_C}`
      : `You played ${pName}, ${Math.abs(diff)} half step${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'too high' : 'too low'}. This is ${name}, on ${whereOnStaff(d.pitch, d.clef)}.`;
  return result(d, false, why, p, pName);
}

function check(q: Question<NoteData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'staff':
      return checkStaff(q.data, answer.columns);
    case 'notes':
      return withOctaveHint(
        checkNotes(q.data, answer.midis),
        [pitchToMidi(q.data.pitch)],
        answer.midis,
      );
    default:
      throw new Error(`Note questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<NoteData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: [[d.pitch]] };
    case 'notes':
      return { kind: 'notes', midis: [pitchToMidi(d.pitch)] };
    default:
      return { kind: 'choice', id: d.ask === 'register' ? String(d.pitch.octave) : d.pitch.letter };
  }
}

export const noteGenerator: Generator<NoteParams, NoteData> = {
  id: 'note',
  modes: ['read', 'write', 'play'],
  parse: (params) => parseWith(noteParamsSchema, params),
  generate,
  check,
  solve,
};
