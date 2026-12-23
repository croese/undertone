/**
 * Triads, sus chords and seventh chords (book ch. 6 and 8), outside any key. Sus chords (6.5) are
 * always in root position, as in the book:
 * - read:  a chord on the staff → its quality, its inversion, or its lead-sheet symbol (`ask`).
 * - hear:  a chord plays (together, then note by note) → its quality, or its inversion. A sus chord's root is always the
 *          lowest note: Csus2 and Gsus4 share their notes, so the bass tells them apart.
 * - write: "Write a D minor triad, first inversion" (or "Write Dm/F") → the notes on the staff.
 * - play:  the same, played on a keyboard (any voicing or octave; the bass note counts).
 */
import { z } from 'zod';
import {
  type ChordId,
  chordTones,
  inversionName,
  isSusChord,
  makeChord,
  parseChordSymbol,
} from '../../engine/chord';
import { CLEFS, type Clef } from '../../engine/notation';
import { formatPitchName, LETTERS, type Pitch, pitchToMidi } from '../../engine/pitch';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  Confusion,
  CheckResult,
  ChoiceOption,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import {
  type ChordTarget,
  checkChord,
  checkPlayedChord,
  chordInWords,
  explainQuality,
  placeChord,
  QUALITY_LABELS,
} from './harmony';
import { parseWith } from './shared';

const QUALITIES = [
  'maj',
  'min',
  'dim',
  'aug',
  'sus2',
  'sus4',
  'dom7',
  'maj7',
  'min7',
  'hdim7',
  'dim7',
] as const;

export const chordParamsSchema = z.strictObject({
  qualities: z.array(z.enum(QUALITIES)).min(1),
  /** Highest inversion asked for: 0 = root position only (capped at 2 for triads). */
  maxInversion: z.number().int().min(0).max(3).default(0),
  /** What read mode asks for, and how write/play name the chord: in words or as a symbol. */
  ask: z.enum(['quality', 'inversion', 'symbol']).default('quality'),
  /** Largest accidental on the root (0 = natural roots). */
  maxRootAccidental: z.number().int().min(0).max(1).default(1),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type ChordParams = z.infer<typeof chordParamsSchema>;

export interface ChordData {
  chord: ChordId;
  clef: Clef;
  voicing: Pitch[];
  ask: ChordParams['ask'];
  /** Choice ids offered (qualities, inversion numbers or symbols). */
  choices: string[];
}

const INVERSION_LABELS = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

type Quality = (typeof QUALITIES)[number];

/**
 * The two qualities a logged confusion is about (for `focus`): from quality names (read, ask quality),
 * chord symbols (read, ask symbol) or a written or played chord (`chord:<quality>`, given as a symbol).
 */
function confusedQualities(c: Confusion): [Quality | undefined, Quality | undefined] {
  const byLabel = (label: string) => QUALITIES.find((q) => QUALITY_LABELS[q] === label);
  const bySymbol = (symbol: string) => {
    try {
      const { quality } = parseChordSymbol(symbol);
      return QUALITIES.find((q) => q === quality);
    } catch {
      return undefined;
    }
  };
  if (c.topic === 'chordQuality') return [byLabel(c.expected), byLabel(c.given)];
  if (c.topic === 'chordSymbol') return [bySymbol(c.expected), bySymbol(c.given)];
  const written = /^chord:(\w+)$/.exec(c.topic)?.[1];
  if (written) return [QUALITIES.find((q) => q === written), bySymbol(c.given)];
  return [undefined, undefined];
}

function randomChord(rng: Rng, params: ChordParams): ChordId {
  for (;;) {
    const quality = pick(rng, params.qualities);
    const accidental = randomInt(rng, 2 * params.maxRootAccidental + 1) - params.maxRootAccidental;
    const root = { letter: pick(rng, LETTERS), accidental };
    // Keep to chords the book would write: no triple accidentals, at most one double.
    const tones = chordTones(root, quality);
    if (tones.some((t) => Math.abs(t.accidental) > 2)) continue;
    if (tones.filter((t) => Math.abs(t.accidental) === 2).length > 1) continue;
    const maxInversion = isSusChord(quality) ? 0 : Math.min(params.maxInversion, tones.length - 1);
    return makeChord(root, quality, randomInt(rng, maxInversion + 1));
  }
}

function symbolChoices(rng: Rng, params: ChordParams, chord: ChordId): string[] {
  const out = new Set([chord.symbol]);
  // Same root, other qualities; then the same chord with another note in the bass.
  for (const q of shuffle(rng, params.qualities)) {
    const inversion = isSusChord(q)
      ? 0
      : Math.min(chord.inversion, chordTones(chord.root, q).length - 1);
    out.add(makeChord(chord.root, q, inversion).symbol);
  }
  const inversions = isSusChord(chord.quality) ? 1 : chord.tones.length;
  for (let inv = 0; inv < inversions && inv <= params.maxInversion; inv++) {
    out.add(makeChord(chord.root, chord.quality, inv).symbol);
  }
  return shuffle(rng, [...out].slice(0, 6));
}

function generate(rng: Rng, params: ChordParams, mode: Mode): Question<ChordData> {
  const chord = randomChord(rng, params);
  const clef = pick(rng, params.clefs);
  const voicing = placeChord(chord, clef);
  const ask = mode === 'hear' && params.ask === 'symbol' ? 'quality' : params.ask;
  const choices =
    ask === 'quality'
      ? [...params.qualities]
      : ask === 'inversion'
        ? INVERSION_LABELS.slice(0, chord.tones.length).map((_, n) => String(n))
        : symbolChoices(rng, params, chord);
  const data: ChordData = { chord, clef, voicing, ask, choices };
  return {
    id: `${chord.symbol}-${clef}-${mode}-${ask}-${voicing.map(pitchToMidi).join('.')}`,
    generator: chordGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: ChordData, mark?: 'correct' | 'expected'): Notation {
  return { clef: d.clef, columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }] };
}

/** Block chord, then broken upwards, then together again. */
function sound(d: ChordData): number[][] {
  const midis = d.voicing.map(pitchToMidi);
  return [midis, ...midis.map((m) => [m]), midis];
}

function described(d: ChordData): string {
  return d.ask === 'symbol' ? d.chord.symbol : chordInWords(d.chord);
}

function promptFor(d: ChordData, mode: Mode): Question['prompt'] {
  const what = {
    quality: 'What quality is this chord?',
    inversion: 'Which inversion is this chord in?',
    symbol: 'Which chord symbol fits?',
  }[d.ask];
  switch (mode) {
    case 'read':
      return { text: what, staff: shown(d) };
    case 'hear':
      return {
        text:
          d.ask === 'inversion'
            ? 'Which inversion do you hear? Listen to the bass.'
            : d.choices.some((id) => id.startsWith('sus'))
              ? 'Which chord do you hear? The root is the lowest note.'
              : 'What quality do you hear?',
        audio: sound(d),
      };
    case 'write':
      return { text: `Write ${described(d)} (${d.clef} clef).` };
    case 'play':
      return { text: `Play ${described(d)}.` };
  }
}

function label(d: ChordData, id: string): ChoiceOption {
  if (d.ask === 'quality') return { id, label: QUALITY_LABELS[id] ?? id };
  if (d.ask === 'inversion') return { id, label: INVERSION_LABELS[Number(id)] ?? id };
  return { id, label: id };
}

function inputFor(d: ChordData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
    case 'hear':
      return { kind: 'choice', options: d.choices.map((id) => label(d, id)) };
    case 'write':
      return {
        kind: 'staff',
        clef: d.clef,
        given: [],
        maxColumns: 1,
        maxNotesPerColumn: d.chord.tones.length + 1,
      };
    case 'play':
      return { kind: 'notes', count: d.chord.tones.length };
  }
}

function target(d: ChordData): ChordTarget {
  const name = d.ask === 'symbol' ? d.chord.symbol : chordInWords(d.chord);
  return {
    chord: d.chord,
    voicing: d.voicing,
    clef: d.clef,
    name,
    hint: explainQuality(d.chord),
  };
}

function choiceResult(
  d: ChordData,
  correct: boolean,
  message: string,
  confusion?: CheckResult['confusion'],
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: sound(d),
    },
    ...(correct || !confusion ? {} : { confusion }),
  };
}

function bassReason(chord: ChordId): string {
  const member = ['root', '3rd', '5th', '7th'][chord.inversion] ?? 'root';
  const stack = chord.tones.map(formatPitchName).join('–');
  return `The bass is ${formatPitchName(chord.bass)}, the ${member} of ${stack}: ${inversionName(chord)}.`;
}

function checkChoice(d: ChordData, id: string): CheckResult {
  const { chord } = d;
  if (d.ask === 'quality') {
    const name = QUALITY_LABELS[chord.quality] ?? chord.quality;
    const why = explainQuality(chord);
    const restack =
      chord.inversion > 0
        ? ` Stack it in thirds first: ${chord.tones.map(formatPitchName).join('–')}.`
        : '';
    if (id === chord.quality) return choiceResult(d, true, `Yes: ${name}. ${why}`);
    const guess = QUALITY_LABELS[id] ?? id;
    return choiceResult(d, false, `It's ${name}, not ${guess}. ${why}${restack}`, {
      topic: 'chordQuality',
      expected: name,
      given: guess,
    });
  }
  if (d.ask === 'inversion') {
    const want = INVERSION_LABELS[chord.inversion] ?? '';
    if (id === String(chord.inversion))
      return choiceResult(d, true, `Yes: ${want}. ${bassReason(chord)}`);
    const guess = INVERSION_LABELS[Number(id)] ?? id;
    return choiceResult(d, false, `It's ${want}, not ${guess}. ${bassReason(chord)}`, {
      topic: 'inversion',
      expected: want,
      given: guess,
    });
  }
  const meaning = `${chordInWords(chord)} (${chord.tones.map(formatPitchName).join(' ')})${chord.inversion > 0 ? `, ${formatPitchName(chord.bass)} in the bass` : ''}`;
  if (id === chord.symbol) return choiceResult(d, true, `Yes: ${chord.symbol} is ${meaning}.`);
  return choiceResult(
    d,
    false,
    `It's ${chord.symbol}: ${meaning}. ${explainQuality(chord)}${chord.inversion > 0 ? ' After the slash comes the bass note.' : ''}`,
    { topic: 'chordSymbol', expected: chord.symbol, given: id },
  );
}

function check(q: Question<ChordData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'staff':
      return checkChord(target(q.data), answer.columns.flat(), true);
    case 'notes':
      return checkPlayedChord(target(q.data), answer.midis);
    default:
      throw new Error(`Chord questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ChordData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: [d.voicing] };
    case 'notes':
      return { kind: 'notes', midis: d.voicing.map(pitchToMidi) };
    default:
      return {
        kind: 'choice',
        id:
          d.ask === 'quality'
            ? d.chord.quality
            : d.ask === 'inversion'
              ? String(d.chord.inversion)
              : d.chord.symbol,
      };
  }
}

export const chordGenerator: Generator<ChordParams, ChordData> = {
  id: 'chord',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(chordParamsSchema, params),
  focus: (params, c) => {
    const [want, got] = confusedQualities(c);
    if (want === undefined || got === undefined) return null;
    // Same quality, different symbol (the bass after the slash): practise that quality alone.
    return { ...params, qualities: want === got ? [want] : [want, got] };
  },
  generate,
  check,
  solve,
};
