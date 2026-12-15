/**
 * Chromatic chords by their Roman numerals (book ch. 19–21, M6b): chords borrowed from the parallel minor
 * (♭VI, iv, vii°7), the Neapolitan (N6) and the augmented sixths (It+6, Fr+6, Ger+6, EnGer+6). With secondary
 * chords in `chords` too, it's §21.6's "which chromatic chord is this?".
 * - read:  the chord on the staff, with the key signature → its numeral.
 * - write: "In C minor, write Ger+6" → the notes on the staff.
 * - play:  the same on a keyboard (the bass note counts).
 * - hear:  a cadence sets up the key, then a short progression → which chord was in the marked place. Every
 *          choice fits the same progression, so only the sound tells them apart; `compare` adds the diatonic
 *          chords worth hearing against (IV against iv, ii⁶ against N6).
 * A drill lists its chords as numerals; each question picks one and a key where it is that chromatic chord
 * (iv is borrowed only in major). "I" in a minor key is the Picardy third, heard at the end (§19.5).
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyCollection, keyId } from '../../engine/key';
import { CLEFS, type Clef } from '../../engine/notation';
import { formatPitchName, type Pitch, pitchToMidi, samePitchName } from '../../engine/pitch';
import { parseProgression, picardyReading, voiceAnalysed } from '../../engine/progression';
import { parseRoman, type RomanAnalysis, romanNumeral } from '../../engine/roman';
import { pick, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import {
  type ChordTarget,
  checkChord,
  checkPlayedChord,
  keyCadence,
  placeChord,
  randomKey,
  romanLabel,
  romanSpoken,
} from './harmony';
import { parseWith } from './shared';

export const chromaticParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major', 'minor']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  /** The chords asked about, as numerals: "♭VI", "iv6", "N6", "Ger+6", "V7/V". */
  chords: z.array(z.string().min(1)).min(1),
  /** Other numerals offered as answers (in read and hear), e.g. the diatonic IV next to iv. */
  compare: z.array(z.string().min(1)).default([]),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type ChromaticParams = z.infer<typeof chromaticParamsSchema>;

export interface ChromaticData {
  key: KeyContext;
  /** The numeral asked about, as the drill lists it. */
  numeral: string;
  chord: ChordId;
  analysis: RomanAnalysis;
  clef: Clef;
  voicing: Pitch[];
  /** Hear: the progression played (its numerals), with the asked chord at `at`. */
  progression: string[];
  at: number;
  /** The progression in four parts (hear prompt and every feedback). */
  heard: Pitch[][];
  /** Numerals offered as answers (read and hear). */
  choices: string[];
}

const READ_CHOICES = 6;

/** A minor key's major tonic: the Picardy third, only at the end of a progression. */
const isPicardy = (numeral: string, key: KeyContext) => numeral === 'I' && key.mode === 'minor';

interface Reading {
  chord: ChordId;
  analysis: RomanAnalysis;
}

/**
 * Naming a chromatic chord tries every secondary reading first, and a question reads each of its choices
 * several times, so readings are cached: they depend only on key and numeral.
 */
const readingCache = new Map<string, Reading | null>();

/** The chord a numeral names in a key, with its analysis, when it reads back as that numeral. */
function reading(numeral: string, key: KeyContext): Reading | null {
  const cacheKey = `${keyId(key)}|${numeral}`;
  const cached = readingCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const chord = parseRoman(numeral, key);
  const analysis =
    chord && (isPicardy(numeral, key) ? picardyReading(chord, key) : romanNumeral(chord, key));
  const found = chord && analysis?.text === numeral ? { chord, analysis } : null;
  readingCache.set(cacheKey, found);
  return found;
}

/** Is this numeral a chromatic chord in this key (so it can be asked about)? */
function asks(numeral: string, key: KeyContext): boolean {
  return reading(numeral, key)?.analysis.chromatic !== undefined;
}

/** The family's words (book §21.6, table 21.6.1). */
function family(a: RomanAnalysis): string {
  switch (a.chromatic) {
    case 'secondary':
      return a.numeral === 'V' ? 'a secondary dominant' : 'a secondary leading-tone chord';
    case 'mixture':
      return 'a chord borrowed from the parallel key';
    case 'neapolitan':
      return 'the Neapolitan';
    case 'augmentedSixth':
      return 'an augmented sixth chord';
    default:
      return 'a diatonic chord';
  }
}

/** ♭6̂ 1̂ … names of an augmented sixth's notes, by type (book §21.2). */
const SIXTH_DEGREES: Record<string, string> = {
  It: '♭6̂, 1̂ and ♯4̂',
  Fr: '♭6̂, 1̂, 2̂ and ♯4̂',
  Ger: '♭6̂, 1̂, ♭3̂ and ♯4̂',
  EnGer: '♭6̂, 1̂, ♯2̂ and ♯4̂ (♭3̂ written as ♯2̂, as it rises to 3̂ in I⁶₄)',
};

/** How the chord is made, in a sentence or two (shown after every answer). */
function explain(key: KeyContext, chord: ChordId, a: RomanAnalysis): string {
  const label = romanLabel(a);
  const notes = chord.tones.map(formatPitchName).join(' ');
  const outside = chord.tones.filter((t) => !keyCollection(key).some((n) => samePitchName(n, t)));
  const marked =
    outside.length > 0
      ? ` ${outside.map(formatPitchName).join(' and ')} ${outside.length === 1 ? "isn't" : "aren't"} in ${formatKey(key)}.`
      : '';
  switch (a.chromatic) {
    case 'mixture':
      return a.degree === 1
        ? `${label} ends a minor-key progression on a major tonic, its 3rd (${formatPitchName(chord.tones[1] as Pitch)}) raised: the Picardy third.`
        : `${label} (${notes}) is borrowed from ${formatPitchName(key.tonic)} minor.${marked} Named as in minor, with ♭ where the root is lower than in major.`;
    case 'neapolitan':
      return `${label} (${notes}) is the Neapolitan: a major triad on ♭2̂, usually with its 3rd (4̂) in the bass. A pre-dominant, it goes to V (often through I⁶₄ or vii°7/V).`;
    case 'augmentedSixth':
      return `${label} (${notes}) is ${SIXTH_DEGREES[a.numeral] ?? ''}: ♭6̂ in the bass and ♯4̂ above it an augmented 6th apart, both moving to 5̂.`;
    case 'secondary':
      return `${label} (${notes}) is ${family(a)} of ${a.applied ?? ''}.${marked}`;
    default:
      return `${label} (${notes}) is diatonic: every note is in ${formatKey(key)}.`;
  }
}

/** The progression a chord is heard in, by what it does (X marks it). Minor keys use i and i⁶₄. */
function contextFor(a: RomanAnalysis, key: KeyContext): string[] {
  const minor = key.mode === 'minor';
  const I = minor ? 'i' : 'I';
  if (a.chromatic === 'mixture' && a.degree === 1) return ['i', 'iv', 'V', 'X'];
  if (a.chromatic === 'augmentedSixth') return [I, 'X', minor ? 'i6/4' : 'I6/4', 'V', I];
  // Dominant-like chords go home: V and vii°, a borrowed ♭VII (pop, §9.6) and vii°7 too. So by ear ♭VII and
  // vii°7 are heard against the key's own V and viiø7.
  if ((a.degree === 7 || a.degree === 5) && a.chromatic !== 'secondary') return [I, 'X', I];
  if (a.chromatic === 'secondary') return [I, 'X'];
  return [I, 'X', 'V', I];
}

/**
 * Choices for a heard chord: the drill's numerals (asked or compared) that fit the same progression in this
 * key. For the Picardy third that's I and the minor tonic, i.
 */
function hearChoices(params: ChromaticParams, key: KeyContext, slot: RomanAnalysis): string[] {
  const all = [...new Set([...params.chords, ...params.compare])];
  if (slot.chromatic === 'mixture' && slot.degree === 1) {
    return all.filter((n) => n === 'I' || n === 'i');
  }
  const context = contextFor(slot, key).join(' ');
  return all.filter((n) => {
    const r = reading(n, key);
    // EnGer+6 sounds exactly like Ger+6 (§21.2): only its spelling differs, so it isn't asked by ear.
    if (r === null || isPicardy(n, key) || r.analysis.numeral === 'EnGer') return false;
    return contextFor(r.analysis, key).join(' ') === context;
  });
}

/** For read: the answer and the drill's other numerals in this key, near ones (same family) first. */
function readChoices(
  rng: Rng,
  params: ChromaticParams,
  key: KeyContext,
  answer: string,
  a: RomanAnalysis,
) {
  const others = [...new Set([...params.chords, ...params.compare])].filter(
    (n) => n !== answer && reading(n, key) !== null && !isPicardy(n, key),
  );
  const near = (n: string) => (reading(n, key)?.analysis.chromatic === a.chromatic ? 0 : 1);
  const picked = shuffle(rng, others)
    .sort((x, y) => near(x) - near(y))
    .slice(0, READ_CHOICES - 1);
  const order = [...params.chords, ...params.compare];
  return [answer, ...picked].sort((x, y) => order.indexOf(x) - order.indexOf(y));
}

function generate(rng: Rng, params: ChromaticParams, mode: Mode): Question<ChromaticData> {
  // A numeral and a key where it's the chromatic chord asked about (and, except by ear, not the Picardy I).
  // By ear, also a key where at least one other choice fits the same progression.
  const fits = (n: string, k: KeyContext) =>
    asks(n, k) &&
    (mode === 'hear'
      ? hearChoices(params, k, (reading(n, k) as Reading).analysis).length >= 2
      : !isPicardy(n, k));
  let key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  let numeral = pick(rng, params.chords);
  for (let tries = 0; !fits(numeral, key); tries++) {
    if (tries > 200)
      throw new Error(`No chromatic chord fits these settings (${params.chords.join(', ')})`);
    key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
    numeral = pick(rng, params.chords);
  }
  // By ear the chord in the slot may be any of the choices, the diatonic ones compared too.
  const slot = (reading(numeral, key) as Reading).analysis;
  const heardChoices = mode === 'hear' ? hearChoices(params, key, slot) : [];
  if (mode === 'hear') numeral = pick(rng, heardChoices);
  const { chord, analysis } = reading(numeral, key) as Reading;
  const clef = pick(rng, params.clefs);
  const progression = contextFor(slot, key).map((n) => (n === 'X' ? numeral : n));
  const at = contextFor(slot, key).indexOf('X');
  const parsed = parseProgression(progression.join(' '), key);
  if (!parsed.ok) throw new Error(parsed.error);
  const heard = voiceAnalysed(parsed.chords);
  const voicing = mode === 'hear' ? (heard[at] ?? []) : placeChord(chord, clef);
  const base = { key, numeral, chord, analysis, clef, voicing, progression, at, heard };
  const choices = mode === 'hear' ? heardChoices : readChoices(rng, params, key, numeral, analysis);
  const data: ChromaticData = { ...base, choices };
  return {
    id: `${keyId(key)}-${numeral}-${clef}-${mode}`,
    generator: chromaticGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: ChromaticData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }],
  };
}

/** "i – iv – ? – V – i": the heard progression with the asked chord hidden. */
function hidden(d: ChromaticData): string {
  return d.progression.map((n, i) => (i === d.at ? '?' : (labelOf(n, d.key) ?? n))).join(' – ');
}

function labelOf(numeral: string, key: KeyContext): string | undefined {
  const r = reading(numeral, key);
  return r ? romanLabel(r.analysis) : undefined;
}

function promptFor(d: ChromaticData, mode: Mode): Question['prompt'] {
  const key = formatKey(d.key);
  const label = romanLabel(d.analysis);
  switch (mode) {
    case 'read':
      return { text: `In ${key}, which Roman numeral is this chord?`, staff: shown(d) };
    case 'hear':
      return {
        text: `The cadence sets up the key. Then: ${hidden(d)}. Which chord is the ?`,
        context: keyCadence(d.key),
        audio: d.heard.map((c) => c.map(pitchToMidi)),
      };
    case 'write':
      return { text: `In ${key}, write ${label} (${d.clef} clef).` };
    case 'play':
      return { text: `In ${key}, play ${label}.` };
  }
}

function inputFor(d: ChromaticData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
    case 'hear':
      return {
        kind: 'choice',
        options: d.choices.map((id) => {
          const r = reading(id, d.key);
          return {
            id,
            label: r ? romanLabel(r.analysis) : id,
            longLabel: r ? romanSpoken(r.analysis) : id,
          };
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

function result(d: ChromaticData, correct: boolean, message: string, mode: Mode, given?: string) {
  const r: CheckResult = {
    correct,
    feedback: {
      message,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: d.heard.map((c) => c.map(pitchToMidi)),
      ...(mode === 'hear' ? { context: keyCadence(d.key) } : {}),
    },
  };
  if (!correct && given) r.confusion = { topic: 'chromatic', expected: d.numeral, given };
  return r;
}

/** What each augmented sixth sounds like (book §21.2). */
const SIXTH_SOUND: Record<string, string> = {
  It: 'It⁺⁶ is the thinnest, three notes with 1̂ doubled',
  Fr: 'Fr⁺⁶ has a whole-tone, slightly sour colour from 2̂',
  Ger: 'Ger⁺⁶ sounds exactly like a dominant seventh chord',
};

/** What to listen for between the chord heard and the one chosen. */
function hearHint(d: ChromaticData, guess: RomanAnalysis | undefined): string {
  const a = d.analysis;
  const pair = [a, guess];
  if (a.chromatic === 'augmentedSixth' && guess?.chromatic === 'augmentedSixth') {
    return `By ear: ${[a, guess].map((x) => SIXTH_SOUND[x.numeral] ?? '').join('; ')}.`;
  }
  if (pair.some((x) => x?.chromatic === 'neapolitan')) {
    return 'N⁶ is a bright major chord a half step above the tonic; iv⁶ and ii°⁶ are minor and diminished.';
  }
  if (pair.some((x) => x?.chromatic === 'mixture' && x.degree === 1)) {
    return 'Listen to the last chord: a Picardy third is major, its 3rd raised.';
  }
  if (pair.some((x) => x?.chromatic === 'mixture')) {
    return "The borrowed chord uses minor's lowered notes (♭3̂, ♭6̂ or ♭7̂), so it sounds darker.";
  }
  return 'Listen to the ? chord against the ones around it.';
}

/** Two augmented sixths mixed up on the staff: the note besides ♭6̂, 1̂ and ♯4̂ tells them apart. */
const SIXTH_READ =
  'Besides ♭6̂, 1̂ and ♯4̂, Fr⁺⁶ adds 2̂ and Ger⁺⁶ ♭3̂ (EnGer⁺⁶ writes it ♯2̂); It⁺⁶ adds nothing.';

function checkChoice(d: ChromaticData, id: string, mode: Mode): CheckResult {
  const want = romanLabel(d.analysis);
  const why = explain(d.key, d.chord, d.analysis);
  if (id === d.numeral) return result(d, true, `Yes: ${want}. ${why}`, mode);
  const guess = reading(id, d.key);
  const guessLabel = guess ? romanLabel(guess.analysis) : id;
  const hint =
    mode === 'hear'
      ? hearHint(d, guess?.analysis)
      : guess && guess.analysis.chromatic !== d.analysis.chromatic
        ? `It's ${family(d.analysis)}, not ${family(guess.analysis)}.`
        : d.analysis.chromatic === 'augmentedSixth'
          ? SIXTH_READ
          : `Compare the notes with the key: which are lowered or raised?`;
  return result(d, false, `It's ${want}, not ${guessLabel}. ${hint} ${why}`, mode, id);
}

function target(d: ChromaticData): ChordTarget {
  return {
    chord: d.chord,
    voicing: d.voicing,
    clef: d.clef,
    key: d.key,
    name: `${romanLabel(d.analysis)} in ${formatKey(d.key)}`,
    hint: explain(d.key, d.chord, d.analysis),
  };
}

function check(q: Question<ChromaticData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id, q.mode);
    case 'staff':
      return checkChord(target(q.data), answer.columns.flat(), true);
    case 'notes':
      return checkPlayedChord(target(q.data), answer.midis);
    default:
      throw new Error(`Chromatic chord questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ChromaticData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'staff':
      return { kind: 'staff', columns: [d.voicing] };
    case 'notes':
      return { kind: 'notes', midis: d.voicing.map(pitchToMidi) };
    default:
      return { kind: 'choice', id: d.numeral };
  }
}

export const chromaticGenerator: Generator<ChromaticParams, ChromaticData> = {
  id: 'chromatic',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(chromaticParamsSchema, params),
  // Two chords mixed up: ask about those two, each offered against the other.
  focus: (params, c) => {
    if (c.topic !== 'chromatic') return null;
    const both = [c.expected, c.given];
    const chords = both.filter((n) => params.chords.includes(n));
    if (chords.length === 0) return null;
    return { ...params, chords, compare: both.filter((n) => !chords.includes(n)) };
  },
  generate,
  check,
  solve,
};
