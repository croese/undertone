/**
 * Which scale fits a chord (book ch. 31.9–31.11, M9b), worked out by the book's method (§31.10): write the chord's
 * notes as a scale, then fill the gaps, never with an augmented 2nd or two half steps in a row. A minor chord
 * also never takes a major 3rd. Those rules alone give the book's whole table; where they allow more scales than
 * it lists (C7 can also take Lydian-Dominant), `usualScales` has the book's and `fittingScales` has all.
 *
 * Also the bebop scale in block chords (§31.11): the tonic 6th chord and the vii°7 take turns under the melody.
 */
import { intervalSemitones, type SpelledInterval } from './interval';
import { type JazzChord, makeJazzChord, memberName } from './jazz';
import type { KeyContext } from './key';
import {
  midiToPitchCandidates,
  mod,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
  spellMidiWithLetter,
} from './pitch';
import { scale, scaleIntervals, type ScaleType } from './scale';

/** Scale names as this course writes them (the book's), how each differs from a scale before it, and other names. */
export const SCALE_INFO: Record<ScaleType, { name: string; about: string; also?: string }> = {
  major: { name: 'major', about: 'the scale every number is counted from', also: 'Ionian' },
  ionian: { name: 'Ionian', about: 'the major scale', also: 'major' },
  naturalMinor: { name: 'natural minor', about: 'major with ♭3, ♭6 and ♭7', also: 'Aeolian' },
  aeolian: { name: 'Aeolian', about: 'the natural minor scale', also: 'natural minor' },
  harmonicMinor: { name: 'harmonic minor', about: 'natural minor with a raised 7' },
  melodicMinor: {
    name: 'melodic minor',
    about: 'major with a ♭3',
    also: 'the ascending form; “jazz minor”',
  },
  dorian: { name: 'Dorian', about: 'natural minor with a raised 6' },
  phrygian: { name: 'Phrygian', about: 'natural minor with a ♭2' },
  lydian: { name: 'Lydian', about: 'major with a ♯4' },
  mixolydian: { name: 'Mixolydian', about: 'major with a ♭7' },
  locrian: { name: 'Locrian', about: 'natural minor with ♭2 and ♭5' },
  majorPentatonic: { name: 'major pentatonic', about: 'major without 4 and 7' },
  minorPentatonic: { name: 'minor pentatonic', about: 'natural minor without 2 and 6' },
  blues: { name: 'blues', about: 'minor pentatonic with a ♭5 added' },
  bebopDominant: { name: 'bebop dominant', about: 'Mixolydian with a major 7 added' },
  bebopMajor: { name: 'bebop major', about: 'major with a ♯5 added' },
  wholeTone: { name: 'whole tone', about: 'six notes, all whole steps' },
  octatonicHalfWhole: {
    name: 'octatonic (half–whole)',
    about: 'eight notes, half and whole steps in turn',
    also: 'a “diminished” scale',
  },
  octatonicWholeHalf: {
    name: 'octatonic (whole–half)',
    about: 'eight notes, whole and half steps in turn',
    also: 'a “diminished” scale',
  },
  phrygianDorian: {
    name: 'Phrygian-Dorian',
    about: 'Dorian with a ♭2',
    also: '2nd mode of melodic minor',
  },
  lydianAugmented: {
    name: 'Lydian-Augmented',
    about: 'Lydian with a ♯5',
    also: '3rd mode of melodic minor',
  },
  lydianDominant: {
    name: 'Lydian-Dominant',
    about: 'Lydian with a ♭7',
    also: '4th mode of melodic minor',
  },
  mixolydianFlat6: {
    name: 'Mixolydian ♭6',
    about: 'Mixolydian with a ♭6',
    also: '5th mode of melodic minor',
  },
  locrianSharp2: {
    name: 'Locrian ♯2',
    about: 'Locrian with a raised 2',
    also: '6th mode of melodic minor',
  },
  altered: {
    name: 'diminished-whole tone',
    about: 'root, 3 and ♭7, with ♭9, ♯9, ♭5 and ♯5',
    also: 'the “altered” scale; 7th mode of melodic minor',
  },
  hexatonic: { name: 'hexatonic', about: 'six notes, half steps and minor 3rds in turn' },
};

/** Scales a chord can be matched to, commonest first. */
const MATCHED: readonly ScaleType[] = [
  'major',
  'mixolydian',
  'dorian',
  'naturalMinor',
  'lydian',
  'melodicMinor',
  'locrian',
  'lydianDominant',
  'altered',
  'locrianSharp2',
  'lydianAugmented',
  'wholeTone',
  'octatonicHalfWhole',
  'octatonicWholeHalf',
  'phrygian',
  'mixolydianFlat6',
  'phrygianDorian',
];

const offsets = (type: ScaleType) => scaleIntervals(type).map((i) => mod(intervalSemitones(i), 12));
const keyOf = (pcs: readonly number[]) => [...pcs].sort((a, b) => a - b).join();
const BY_NOTES = new Map(MATCHED.map((t) => [keyOf(offsets(t)), t]));

/** The chords of the book's table (§31.10) where it lists fewer scales than fit, or prefers an order. */
const USUAL: Record<string, readonly ScaleType[]> = {
  '1 3 5 7': ['major', 'lydian'],
  '1 ♭3 5 ♭7': ['dorian', 'naturalMinor'],
  '1 ♭3 ♭5 ♭7': ['locrian', 'locrianSharp2'],
  '1 3 5 ♭7': ['mixolydian'],
};

/** Semitones of the chord's notes above its root, in order. */
export function chordOffsets(chord: JazzChord): number[] {
  return [...new Set(chord.tones.map((t) => mod(pitchClass(t) - pitchClass(chord.root), 12)))].sort(
    (a, b) => a - b,
  );
}

export interface Gap {
  /** Semitones above the root, where it starts and ends (12: the root again). */
  from: number;
  to: number;
  /** Ways to fill it: the notes to add, as semitones above the root. */
  fills: number[][];
}

/** Whole and half steps adding up to `size`, as few as possible: 3 → H W or W H, 4 → W W. */
function stepsFor(size: number): number[][] {
  const count = Math.ceil(size / 2);
  const build = (left: number, n: number): number[][] =>
    n === 0
      ? left === 0
        ? [[]]
        : []
      : [1, 2].flatMap((s) => (s <= left ? build(left - s, n - 1).map((r) => [s, ...r]) : []));
  return build(size, count);
}

/** Where the chord's notes are more than a whole step apart, and what could go between. */
export function chordGaps(chord: JazzChord): Gap[] {
  const notes = chordOffsets(chord);
  return notes.flatMap((from, i) => {
    const to = notes[i + 1] ?? 12;
    if (to - from <= 2) return [];
    const fills = stepsFor(to - from).map((steps) => {
      let at = from;
      return steps.slice(0, -1).map((s) => (at += s));
    });
    return [{ from, to, fills }];
  });
}

/** No two half steps in a row, counting round the octave. */
function stepsWell(pcs: readonly number[]): boolean {
  const sorted = [...pcs].sort((a, b) => a - b);
  const steps = sorted.map((p, i) => (sorted[i + 1] ?? 12 + (sorted[0] ?? 0)) - p);
  return steps.every((s, i) => s <= 2 && !(s === 1 && steps[(i + 1) % steps.length] === 1));
}

/** Every named scale the method gives for a chord, commonest first. */
export function fittingScales(chord: JazzChord): ScaleType[] {
  let sets: number[][] = [chordOffsets(chord)];
  for (const gap of chordGaps(chord))
    sets = sets.flatMap((s) => gap.fills.map((fill) => [...s, ...fill]));
  const minor = chord.members.some((m) => m.number === 3 && m.alter === -1);
  const types = sets
    .filter((s) => stepsWell(s) && !(minor && s.includes(4)))
    .flatMap((s) => BY_NOTES.get(keyOf(s)) ?? []);
  return [...new Set(types)].sort((a, b) => MATCHED.indexOf(a) - MATCHED.indexOf(b));
}

/** The scales players reach for first: the book's table, also for a listed chord's plain extensions (C9, Cm11). */
export function usualScales(chord: JazzChord): ScaleType[] {
  const fits = fittingScales(chord);
  const seventh = chord.members
    .filter((m) => [1, 3, 5, 7].includes(m.number))
    .map(memberName)
    .join(' ');
  const usual = (USUAL[seventh] ?? []).filter((t) => fits.includes(t));
  return usual.length > 0 ? usual : fits;
}

export interface ScaleNote {
  pitch: Pitch;
  /** "♯4", "♭7". */
  degree: string;
  /** The chord member it is ("3", "♯11"), or null for a note that fills a gap. */
  member: string | null;
}

const SIGNS: Record<string, string> = { d: '♭', m: '♭', A: '♯' };
const degreeLabel = (i: SpelledInterval) => `${SIGNS[i.quality] ?? ''}${String(i.number)}`;

/** The scale on the chord's root, chord notes spelled as the chord spells them, without double accidentals. */
export function scaleOverChord(chord: JazzChord, type: ScaleType, octave = 4): ScaleNote[] {
  const root: Pitch = { ...chord.root, octave };
  return scale(root, type).map((p, i) => {
    const midi = pitchToMidi(p);
    const m = chord.tones.findIndex((t) => pitchClass(t) === mod(midi, 12));
    const tone = chord.shown[m];
    const spelled = tone ? spellMidiWithLetter(midi, tone.letter) : p;
    const plain =
      spelled && Math.abs(spelled.accidental) < 2 ? spelled : midiToPitchCandidates(midi)[0];
    const member = chord.members[m];
    return {
      pitch: plain ?? p,
      degree: degreeLabel(scaleIntervals(type)[i] as SpelledInterval),
      member: member ? memberName(member) : null,
    };
  });
}

/** Are these the scale's notes on this tonic, whatever their spelling? */
export function sameNotes(tonic: PitchName, type: ScaleType, notes: readonly PitchName[]): boolean {
  const want = offsets(type).map((o) => mod(o + pitchClass(tonic), 12));
  return keyOf(want) === keyOf([...new Set(notes.map(pitchClass))]);
}

// ── The bebop scale in block chords (§31.11) ──────────────────────────────────────────────────────

export interface BlockChord {
  /** Lowest first; the melody is on top. */
  notes: Pitch[];
  symbol: string;
}

/**
 * The bebop major scale (in minor, with a ♭3) from tonic to tonic, each note on top of a close four-note chord: the
 * tonic 6th chord under 1, 3, 5 and 6, and the leading-tone °7 chord under the notes between.
 */
export function harmonizeBebop(k: KeyContext, octave = 5): BlockChord[] {
  const tonic: Pitch = { ...k.tonic, octave };
  const melody = scale(tonic, 'bebopMajor').map((p, i) =>
    k.mode === 'minor' && i === 2
      ? (spellMidiWithLetter(pitchToMidi(p) - 1, p.letter) as Pitch)
      : p,
  );
  const top = [...melody, { ...tonic, octave: octave + 1 }];
  const home = makeJazzChord(k.tonic, k.mode === 'minor' ? 'm6' : '6');
  const leading = melody[7] as Pitch;
  const passing = makeJazzChord({ letter: leading.letter, accidental: leading.accidental }, '°7');
  return top.map((p, i) => {
    // Notes 2, 4, ♯5 and 7 of the scale: the passing ones.
    const chord = i % 2 === 1 ? passing : home;
    const under = chord.shown
      .filter((t) => pitchClass(t) !== pitchClass(p))
      .map((t) => {
        const below = mod(pitchClass(p) - pitchClass(t), 12);
        return spellMidiWithLetter(pitchToMidi(p) - below, t.letter) as Pitch;
      })
      .sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
    return { notes: [...under, p], symbol: chord.symbol };
  });
}
