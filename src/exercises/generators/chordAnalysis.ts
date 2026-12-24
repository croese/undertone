/**
 * Analyzing chords (book §6.4): a triad with a doubled note, spread over the grand staff.
 * - `ask: 'root'`:   which note is the root? The choices are the chord's three notes.
 * - `ask: 'symbol'`: its lead-sheet symbol, bass note included.
 * Read only. The feedback shows the chord next to its stack of 3rds, the step the lesson teaches.
 */
import { z } from 'zod';
import {
  type ChordId,
  chordSymbol,
  chordTones,
  makeChord,
  MEMBER_NAMES,
  voiceChord,
} from '../../engine/chord';
import { splitGrandStaff } from '../../engine/notation';
import {
  formatPitchName,
  LETTERS,
  type Pitch,
  type PitchName,
  pitchToMidi,
  samePitchName,
} from '../../engine/pitch';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  type Confusion,
  confusedPair,
  type Generator,
  type Question,
} from '../framework/types';
import { explainQuality, QUALITY_LABELS } from './harmony';
import { parseWith } from './shared';

const TRIADS = ['maj', 'min', 'dim', 'aug'] as const;
type Triad = (typeof TRIADS)[number];

export const chordAnalysisParamsSchema = z.strictObject({
  ask: z.enum(['root', 'symbol']),
  /** Two or more, so that a symbol's quality can be wrong. */
  qualities: z.array(z.enum(TRIADS)).min(2),
  maxInversion: z.number().int().min(0).max(2).default(2),
  /** Largest accidental on the root (0 = natural roots). */
  maxRootAccidental: z.number().int().min(0).max(1).default(0),
});

export type ChordAnalysisParams = z.infer<typeof chordAnalysisParamsSchema>;

/** One symbol to choose: a triad on any of the chord's notes, over any of them. */
interface Reading {
  root: PitchName;
  quality: Triad;
  bass: PitchName;
}

export interface ChordAnalysisData {
  chord: ChordId;
  /** Four notes, bass first: the triad's three and one of them again. */
  voicing: Pitch[];
  ask: ChordAnalysisParams['ask'];
  /** `ask: 'symbol'` only. */
  readings: Reading[];
}

const INVERSIONS = ['root position', '1st inversion', '2nd inversion'];
const symbolOf = (r: Reading) => chordSymbol(r.root, r.quality, r.bass);
const names = (tones: readonly PitchName[]) => tones.map(formatPitchName).join('–');

function randomTriad(rng: Rng, params: ChordAnalysisParams): ChordId {
  const span = 2 * params.maxRootAccidental + 1;
  for (;;) {
    const quality = pick(rng, params.qualities);
    const root = {
      letter: pick(rng, LETTERS),
      accidental: randomInt(rng, span) - params.maxRootAccidental,
    };
    // Double sharps and flats are for the chord drills: here the notes are hard enough to find.
    if (chordTones(root, quality).some((t) => Math.abs(t.accidental) > 1)) continue;
    return makeChord(root, quality, randomInt(rng, params.maxInversion + 1));
  }
}

/** Lowest and highest bass notes, F2 to B3, and the top of the chord, A5: at most one ledger line. */
const [LOWEST_BASS, HIGHEST_BASS, TOP] = [41, 59, 81];

/**
 * Every way to spread the chord: the bass on the lower staff, three notes above it with no gap over an octave, at least one
 * of them on the upper staff, all three members there and more than an octave from bottom to top.
 */
function spreads(chord: ChordId): Pitch[][] {
  const pitches = (low: number, high: number, tones: readonly PitchName[]) =>
    tones
      .flatMap((t) => [1, 2, 3, 4, 5].map((octave): Pitch => ({ ...t, octave })))
      .filter((p) => pitchToMidi(p) >= low && pitchToMidi(p) <= high)
      .sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
  const out: Pitch[][] = [];
  for (const bass of pitches(LOWEST_BASS, HIGHEST_BASS, [chord.bass])) {
    const extend = (voices: Pitch[]) => {
      const last = pitchToMidi(voices.at(-1) as Pitch);
      if (voices.length === 4) {
        const whole = chord.tones.every((t) => voices.some((v) => samePitchName(v, t)));
        // By how the notes are written, not how they sound: C♭4 sounds as B3 but goes on the upper staff.
        const staves = splitGrandStaff(voices);
        const both = staves.bass.includes(bass) && staves.treble.length > 0;
        if (whole && both && last >= 64 && last - pitchToMidi(bass) > 12) out.push(voices);
        return;
      }
      for (const next of pitches(last + 1, Math.min(last + 12, TOP), chord.tones))
        extend([...voices, next]);
    };
    extend([bass]);
  }
  return out;
}

/**
 * Six symbols: a triad on each of the chord's three notes over the note in the bass, then the same three with either another
 * quality or another bass. Every root and every quality comes up equally often, so the choices alone give nothing away, and
 * one of them always takes the bass note for the root.
 */
function readingsFor(rng: Rng, params: ChordAnalysisParams, chord: ChordId): Reading[] {
  const quality = chord.quality as Triad;
  const { bass } = chord;
  const other =
    params.maxInversion === 0 || rng.next() < 0.5
      ? {
          quality: pick(
            rng,
            params.qualities.filter((q) => q !== quality),
          ),
          bass,
        }
      : {
          quality,
          bass: pick(
            rng,
            chord.tones.filter((t) => !samePitchName(t, bass)),
          ),
        };
  return shuffle(
    rng,
    [{ quality, bass }, other].flatMap((r) => chord.tones.map((root) => ({ root, ...r }))),
  );
}

function generate(rng: Rng, params: ChordAnalysisParams): Question<ChordAnalysisData> {
  const chord = randomTriad(rng, params);
  const data: ChordAnalysisData = {
    chord,
    voicing: pick(rng, spreads(chord)),
    ask: params.ask,
    readings: params.ask === 'symbol' ? readingsFor(rng, params, chord) : [],
  };
  return {
    id: `${chord.symbol}-${data.voicing.map(pitchToMidi).join('.')}-${params.ask}`,
    generator: chordAnalysisGenerator.id,
    mode: 'read',
    prompt: {
      text:
        params.ask === 'root'
          ? 'Which note is the root of this chord?'
          : 'Which chord symbol fits? Look at the bass note too.',
      staff: {
        clef: 'grand',
        columns: [{ notes: data.voicing.map((pitch) => ({ pitch })) }],
      },
    },
    input: {
      kind: 'choice',
      options:
        params.ask === 'root'
          ? // In letter order: the stack's order would show the root.
            [...chord.tones]
              .sort((a, b) => LETTERS.indexOf(a.letter) - LETTERS.indexOf(b.letter))
              .map((t) => ({
                id: formatPitchName(t),
                label: formatPitchName(t),
                key: t.letter.toLowerCase(),
              }))
          : data.readings.map((r) => ({ id: symbolOf(r), label: symbolOf(r) })),
    },
    data,
  };
}

/** The three steps: "Stacked in 3rds the notes are D–F–A, so the root is D. …" */
function steps({ chord, ask }: ChordAnalysisData): string {
  const stack = `Stacked in 3rds the notes are ${names(chord.tones)}, so the root is ${formatPitchName(chord.root)}.`;
  if (ask === 'root') return stack;
  const bass = formatPitchName(chord.bass);
  return `${stack} ${explainQuality(chord)} The bass is ${bass}, the ${MEMBER_NAMES[chord.inversion] ?? 'root'}: ${chord.symbol}.`;
}

function result(d: ChordAnalysisData, message: string, confusion?: Confusion): CheckResult {
  const mark = confusion ? 'expected' : 'correct';
  const stack = voiceChord(makeChord(d.chord.root, d.chord.quality), 4);
  return {
    correct: !confusion,
    feedback: {
      message,
      answer: {
        clef: 'grand',
        columns: [d.voicing, stack].map((notes) => ({
          notes: notes.map((pitch) => ({ pitch, mark })),
        })),
        labels: [d.ask === 'root' ? 'chord' : d.chord.symbol, 'stack'],
      },
      audio: [d.voicing, stack].map((notes) => notes.map(pitchToMidi)),
    },
    ...(confusion ? { confusion } : {}),
  };
}

/** The mistake of naming the chord after `root`, one of its other notes. */
function wrongRoot(d: ChordAnalysisData, root: PitchName): [string, Confusion] {
  const { chord } = d;
  const given = MEMBER_NAMES[chord.tones.findIndex((t) => samePitchName(t, root))] ?? '';
  const inBass = samePitchName(root, chord.bass);
  return [
    `${formatPitchName(root)} is the ${given}, not the root${inBass ? ": it's only the lowest note" : ''}.`,
    { topic: 'chordRoot', expected: 'root', given },
  ];
}

function checkChoice(d: ChordAnalysisData, id: string): CheckResult {
  const { chord } = d;
  if (d.ask === 'root') {
    const chosen = chord.tones.find((t) => formatPitchName(t) === id);
    if (!chosen) throw new Error(`Not one of the chord's notes: ${id}`);
    if (samePitchName(chosen, chord.root)) return result(d, `Yes. ${steps(d)}`);
    const [message, confusion] = wrongRoot(d, chosen);
    return result(d, `${message} ${steps(d)}`, confusion);
  }
  if (id === chord.symbol) return result(d, `Yes. ${steps(d)}`);
  const chosen = d.readings.find((r) => symbolOf(r) === id);
  if (!chosen) throw new Error(`Not one of the symbols: ${id}`);
  let slip: [string, Confusion];
  if (!samePitchName(chosen.root, chord.root)) slip = wrongRoot(d, chosen.root);
  else if (chosen.quality !== chord.quality) {
    const [expected, given] = [chord.quality, chosen.quality].map((q) => QUALITY_LABELS[q] ?? q);
    slip = [
      `The root is right, but the chord is ${expected ?? ''}, not ${given ?? ''}.`,
      { topic: 'chordQuality', expected: expected ?? '', given: given ?? '' },
    ];
  } else {
    const at = chord.tones.findIndex((t) => samePitchName(t, chosen.bass));
    slip = [
      `The chord is right, but the lowest note is ${formatPitchName(chord.bass)}, not ${formatPitchName(chosen.bass)}.`,
      {
        topic: 'inversion',
        expected: INVERSIONS[chord.inversion] ?? '',
        given: INVERSIONS[at] ?? '',
      },
    ];
  }
  return result(d, `${slip[0]} ${steps(d)}`, slip[1]);
}

function check(q: Question<ChordAnalysisData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice')
    throw new Error(`Chord analysis questions don't take ${answer.kind} answers`);
  return checkChoice(q.data, answer.id);
}

export const chordAnalysisGenerator: Generator<ChordAnalysisParams, ChordAnalysisData> = {
  id: 'chordAnalysis',
  modes: ['read'],
  parse: (params) => parseWith(chordAnalysisParamsSchema, params),
  // A wrong root or bass can happen in any chord, so only mixed-up qualities narrow the drill.
  focus: (params, c) => {
    if (c.topic !== 'chordQuality') return null;
    const quality = (label: string) => TRIADS.find((q) => QUALITY_LABELS[q] === label);
    const pair = confusedPair(quality(c.expected), quality(c.given));
    return pair ? { ...params, qualities: pair } : null;
  },
  generate,
  check,
  solve: ({ data: { ask, chord } }) => ({
    kind: 'choice',
    id: ask === 'root' ? formatPitchName(chord.root) : chord.symbol,
  }),
};
