/**
 * Roman numerals: diatonic chords in a key (book ch. 7.1–7.3, 8.3).
 * - read:  a chord on the staff, with the key signature → its Roman numeral (with inversion figures).
 * - hear:  functional ear training (PLAN §7): a cadence sets up a new key each question, then a chord
 *          plays → which numeral. The figures aren't asked by ear; only the chord's function.
 * - write: "In B♭ major, write ii⁶" → the notes on the staff.
 * - play:  the same on a keyboard (any voicing; the bass note counts).
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { CLEFS, type Clef } from '../../engine/notation';
import { formatPitchName, type Pitch, pitchToMidi } from '../../engine/pitch';
import { diatonicChord, type RomanAnalysis, romanNumeral } from '../../engine/roman';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** The scale degree a Roman numeral label starts with ("vii°⁷" → 7, "IV⁶" → 4), for `focus`. */
function degreeOfNumeral(label: string): number | undefined {
  const numeral = /^(vii|vi|v|iv|iii|ii|i)/i.exec(label)?.[1];
  return numeral ? NUMERALS.indexOf(numeral.toUpperCase()) + 1 : undefined;
}
import {
  type ChordTarget,
  checkChord,
  checkPlayedChord,
  keyCadence,
  placeChord,
  randomKey,
  romanLabel,
  romanSpoken,
  voiceOne,
} from './harmony';
import { parseWith } from './shared';

export const romanParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  /** Largest key signature used. */
  maxKeyAccidentals: z.number().int().min(0).max(7).default(4),
  /** Scale degrees of the chords asked about (e.g. [1, 4, 5] for an easy start). */
  degrees: z.array(z.number().int().min(1).max(7)).min(2).default([1, 2, 3, 4, 5, 6, 7]),
  sevenths: z.enum(['none', 'only', 'mixed']).default('none'),
  /** Highest inversion asked for (read, write, play). */
  maxInversion: z.number().int().min(0).max(3).default(0),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type RomanParams = z.infer<typeof romanParamsSchema>;

export interface RomanData {
  key: KeyContext;
  degree: number;
  seventh: boolean;
  chord: ChordId;
  analysis: RomanAnalysis;
  clef: Clef;
  voicing: Pitch[];
  /** Read: the numerals offered (choice ids "degree/seventh/inversion"). Hear: degrees. */
  choices: string[];
}

/** How many numerals read mode offers. */
const READ_CHOICES = 6;

const idOf = (degree: number, seventh: boolean, inversion: number) =>
  `${String(degree)}/${seventh ? '7' : '3'}/${String(inversion)}`;

function parseId(id: string): { degree: number; seventh: boolean; inversion: number } {
  const [d, s, i] = id.split('/');
  return { degree: Number(d), seventh: s === '7', inversion: Number(i) };
}

function analyse(
  k: KeyContext,
  degree: number,
  seventh: boolean,
  inversion: number,
): RomanAnalysis {
  const a = romanNumeral(diatonicChord(k, degree, seventh, inversion), k);
  if (!a) throw new Error(`No Roman numeral for degree ${String(degree)} in ${formatKey(k)}`);
  return a;
}

/**
 * The answer and the most useful wrong ones: the same chord in other inversions, then chords a 3rd
 * away (they share two notes: vi and IV, iii and V), then the rest.
 */
function readChoices(rng: Rng, params: RomanParams, d: Omit<RomanData, 'choices'>): string[] {
  const maxInv = Math.min(params.maxInversion, d.seventh ? 3 : 2);
  const all: string[] = [];
  for (const degree of params.degrees)
    for (let inv = 0; inv <= maxInv; inv++) all.push(idOf(degree, d.seventh, inv));
  const answer = idOf(d.degree, d.seventh, d.chord.inversion);
  const rank = (id: string) => {
    const c = parseId(id);
    if (c.degree === d.degree) return 0;
    const gap = Math.abs(c.degree - d.degree);
    return gap === 2 || gap === 5 ? 1 : 2;
  };
  const others = shuffle(
    rng,
    all.filter((id) => id !== answer),
  ).sort((a, b) => rank(a) - rank(b));
  return [answer, ...others.slice(0, READ_CHOICES - 1)].sort((a, b) => {
    const x = parseId(a);
    const y = parseId(b);
    return x.degree - y.degree || x.inversion - y.inversion;
  });
}

function generate(rng: Rng, params: RomanParams, mode: Mode): Question<RomanData> {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const degree = pick(rng, params.degrees);
  const seventh = params.sevenths === 'only' || (params.sevenths === 'mixed' && rng.next() < 0.5);
  const maxInv = mode === 'hear' ? 0 : Math.min(params.maxInversion, seventh ? 3 : 2);
  const inversion = randomInt(rng, maxInv + 1);
  const chord = diatonicChord(key, degree, seventh, inversion);
  const analysis = analyse(key, degree, seventh, inversion);
  const clef = pick(rng, params.clefs);
  const voicing = mode === 'hear' ? voiceOne(chord) : placeChord(chord, clef);
  const base = { key, degree, seventh, chord, analysis, clef, voicing };
  const choices =
    mode === 'hear'
      ? [...params.degrees].sort((a, b) => a - b).map(String)
      : readChoices(rng, params, base);
  const data: RomanData = { ...base, choices };
  return {
    id: `${keyId(key)}-${analysis.text}-${clef}-${mode}`,
    generator: romanGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: RomanData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }],
  };
}

function promptFor(d: RomanData, mode: Mode): Question['prompt'] {
  const key = formatKey(d.key);
  const label = romanLabel(d.analysis);
  switch (mode) {
    case 'read':
      return { text: `In ${key}, which Roman numeral is this chord?`, staff: shown(d) };
    case 'hear':
      return {
        text: 'The cadence sets up the key. Which chord comes after it?',
        context: keyCadence(d.key),
        audio: [d.voicing.map(pitchToMidi)],
      };
    case 'write':
      return { text: `In ${key}, write ${label} (${d.clef} clef).` };
    case 'play':
      return { text: `In ${key}, play ${label}.` };
  }
}

function inputFor(d: RomanData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
      return {
        kind: 'choice',
        options: d.choices.map((id) => {
          const c = parseId(id);
          const a = analyse(d.key, c.degree, c.seventh, c.inversion);
          return { id, label: romanLabel(a), longLabel: romanSpoken(a) };
        }),
      };
    case 'hear':
      return {
        kind: 'choice',
        options: d.choices.map((id) => {
          const a = analyse(d.key, Number(id), d.seventh, 0);
          return { id, label: romanLabel(a), longLabel: romanSpoken(a) };
        }),
      };
    case 'write':
      return {
        kind: 'staff',
        clef: d.clef,
        keySignature: d.key,
        given: [],
        maxColumns: 1,
        maxNotesPerColumn: d.chord.tones.length + 1,
      };
    case 'play':
      return { kind: 'notes', count: d.chord.tones.length };
  }
}

const DEGREE_WORDS = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

/** How the numeral becomes notes: "V⁷ in D major: the chord on the 5th note, A: A C♯ E G." */
function spellOut(d: RomanData): string {
  const tones = d.chord.tones.map(formatPitchName).join(' ');
  const raised =
    d.key.mode === 'minor' && (d.degree === 5 || d.degree === 7)
      ? ' In minor, chords on 5 and 7 use the raised leading tone (harmonic minor).'
      : '';
  const bass =
    d.chord.inversion > 0 ? ` The figures put ${formatPitchName(d.chord.bass)} in the bass.` : '';
  return `${romanLabel(d.analysis)} in ${formatKey(d.key)} is the chord on the ${DEGREE_WORDS[d.degree] ?? ''} note, ${formatPitchName(d.chord.root)}: ${tones}.${raised}${bass}`;
}

/** What each chord does, by function, so it fits major and minor alike (book ch. 7.2). */
function hearingTip(a: RomanAnalysis): string {
  const tips = [
    '',
    'The tonic chord is home: it sounds finished.',
    'The supertonic chord leans towards the dominant; it often comes just before it.',
    'The mediant chord is rare; it shares two notes with the tonic chord.',
    'The subdominant chord moves away from home, softly.',
    'The dominant chord has the leading tone and pulls back home.',
    'The submediant chord shares two notes with the tonic chord but has the other colour (major vs. minor).',
    'The leading-tone chord is tense and wants to resolve home.',
  ];
  return tips[a.degree] ?? '';
}

function result(
  d: RomanData,
  correct: boolean,
  message: string,
  mode: Mode,
  confusion?: CheckResult['confusion'],
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: [d.voicing.map(pitchToMidi)],
      ...(mode === 'hear' ? { context: keyCadence(d.key) } : {}),
    },
    ...(correct || !confusion ? {} : { confusion }),
  };
}

function checkChoice(d: RomanData, id: string, mode: Mode): CheckResult {
  const want = romanLabel(d.analysis);
  if (mode === 'hear') {
    const wantPlain = d.analysis.numeral + d.analysis.qualityMark;
    if (id === String(d.degree))
      return result(d, true, `Yes: ${wantPlain}. ${hearingTip(d.analysis)}`, mode);
    const guess = analyse(d.key, Number(id), d.seventh, 0);
    const guessPlain = guess.numeral + guess.qualityMark;
    return result(
      d,
      false,
      `It was ${wantPlain}, not ${guessPlain}. ${hearingTip(d.analysis)} ${hearingTip(guess)}`,
      mode,
      { topic: `roman:${d.key.mode}`, expected: wantPlain, given: guessPlain },
    );
  }
  const answerId = idOf(d.degree, d.seventh, d.chord.inversion);
  if (id === answerId) return result(d, true, `Yes: ${want}. ${spellOut(d)}`, mode);
  const c = parseId(id);
  const guess = romanLabel(analyse(d.key, c.degree, c.seventh, c.inversion));
  const why =
    c.degree === d.degree
      ? `Right chord, wrong inversion: ${formatPitchName(d.chord.bass)} is in the bass.`
      : `Stack the notes in thirds to find the root: ${formatPitchName(d.chord.root)}, the ${DEGREE_WORDS[d.degree] ?? ''} note of ${formatKey(d.key)}.`;
  return result(d, false, `It's ${want}, not ${guess}. ${why} ${spellOut(d)}`, mode, {
    topic: `roman:${d.key.mode}`,
    expected: want,
    given: guess,
  });
}

function target(d: RomanData): ChordTarget {
  return {
    chord: d.chord,
    voicing: d.voicing,
    clef: d.clef,
    key: d.key,
    name: `${romanLabel(d.analysis)} in ${formatKey(d.key)}`,
    hint: spellOut(d),
  };
}

function check(q: Question<RomanData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id, q.mode);
    case 'staff':
      return checkChord(target(q.data), answer.columns.flat(), true);
    case 'notes':
      return checkPlayedChord(target(q.data), answer.midis);
    default:
      throw new Error(`Roman numeral questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<RomanData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: [d.voicing] };
    case 'notes':
      return { kind: 'notes', midis: d.voicing.map(pitchToMidi) };
    default:
      return {
        kind: 'choice',
        id: q.mode === 'hear' ? String(d.degree) : idOf(d.degree, d.seventh, d.chord.inversion),
      };
  }
}

export const romanGenerator: Generator<RomanParams, RomanData> = {
  id: 'roman',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(romanParamsSchema, params),
  focus: (params, c) => {
    const mode = /^roman:(major|minor)$/.exec(c.topic)?.[1] as KeyContext['mode'] | undefined;
    if (!mode) return null;
    const want = degreeOfNumeral(c.expected);
    const got = degreeOfNumeral(c.given);
    if (want === undefined || got === undefined) return null;
    // The right chord in the wrong inversion: practise that chord (its inversions) alone.
    return { ...params, keyModes: [mode], degrees: want === got ? [want, want] : [want, got] };
  },
  generate,
  check,
  solve,
};
