/**
 * Accompaniment patterns played over a progression (book ch. 14, M8c): `engine/texture.ts`'s patterns made into
 * notes in a key, for the pattern player (`PatternPlayer`), the texture drill (`generators/texture.ts`) and the
 * contrast drill (`generators/contrast.ts`). Pure: notes, staff lines, a step grid and a timeline.
 *
 * Voicing: the bass is the chord's root from E2 up (a polka's "pah" alternates it with the fifth); block chords
 * are the triad in close position from C4 up; an Alberti bass breaks the triad in close position from C3; an
 * arpeggio spreads it from a low root up to the twelfth above (root, fifth, octave, tenth, twelfth). In the chorale texture the top voice is a melody moving by
 * the nearest chord tone, the other two tones close under it.
 *
 * Steps are sixteenths. A note held over a chord change is cut there and the new chord struck, except a note
 * that starts a step or two before the change, which anticipates it: it takes the new chord (a pushed "and" of 4).
 */
import { textureProgression } from '../content/textureProgressions';
import type { ChordId } from '../engine/chord';
import type { CpStaffLine } from '../engine/counterpoint';
import { formatKey, type KeyContext } from '../engine/key';
import type { Clef } from '../engine/notation';
import { type Pitch, type PitchName, pitchClass, pitchToMidi } from '../engine/pitch';
import { barChords } from '../engine/popForm';
import type { SoundVoice, TimedNote } from '../engine/rhythmPlayback';
import { parseRoman } from '../engine/roman';
import {
  ACCOMPANIMENT_IDS,
  ACCOMPANIMENTS,
  type Accompaniment,
  type AccompanimentId,
  DRUM_NAMES,
  DRUM_NOTES,
  type Drum,
  isDrum,
  type PatternPart,
  partLengths,
  STEPS_PER_BAR,
  type StepGrid,
  type StepValue,
  stepValues,
} from '../engine/texture';
import type { Timeline } from '../engine/timeline';

/** A chord and the steps it lasts, [start, end). */
export interface ChordSpan {
  numeral: string;
  chord: ChordId;
  start: number;
  end: number;
}

/** "I V vi IV" (a chord a bar; "ii-V" splits one) as chords over steps. */
export function chordSpans(bars: string, k: KeyContext): ChordSpan[] {
  return bars
    .trim()
    .split(/\s+/)
    .flatMap((bar, b) => {
      const chords = barChords(bar);
      const each = STEPS_PER_BAR / chords.length;
      return chords.map((numeral, i) => {
        const chord = parseRoman(numeral.replace(/7$/, ''), k);
        if (!chord) throw new Error(`Not a numeral in ${formatKey(k)}: ${numeral}`);
        const start = b * STEPS_PER_BAR + i * each;
        return { numeral, chord, start, end: start + each };
      });
    });
}

/** The pitch `name` at or above `floor` (MIDI), as low as it can be. */
export function pitchAbove(name: PitchName, floor: number): Pitch {
  let octave = Math.floor(floor / 12) - 2;
  while (pitchToMidi({ ...name, octave }) < floor) octave++;
  return { ...name, octave };
}

/** A note of a part: when, how long (steps), and its pitches (none for a drum hit). */
export interface PartNote {
  start: number;
  length: number;
  pitches: Pitch[];
}

export interface RealizedPart {
  role: PatternPart['role'];
  name: string;
  notes: PartNote[];
  /** How long each note sounds, in steps, if shorter than written. */
  play?: number;
}

const PART_NAMES: Record<Exclude<PatternPart['role'], Drum>, string> = {
  chord: 'Chords',
  bass: 'Bass',
  broken: 'Broken chord',
};

/** How many patterns have a part in this role (a drum used by one pattern names it). */
const patternsWith = (role: PatternPart['role']) =>
  ACCOMPANIMENT_IDS.filter((id) => ACCOMPANIMENTS[id].parts.some((p) => p.role === role)).length;

/**
 * A part's name on the grid and the staff. `neutral` (a drill's prompt) gives names no single pattern has, so the
 * names can't give the answer away: chords and broken chords by their kind, a drum only one pattern uses
 * (the clave, the side stick) "Percussion".
 */
export function partName(
  a: Accompaniment,
  role: PatternPart['role'],
  { neutral = false }: { neutral?: boolean } = {},
): string {
  if (isDrum(role)) return neutral && patternsWith(role) < 2 ? 'Percussion' : DRUM_NAMES[role];
  if (neutral) return PART_NAMES[role];
  if (role === 'broken') return a.voicing === 'close' ? 'Alberti bass' : 'Arpeggio';
  if (role === 'chord' && a.homorhythmic) return 'Chorale';
  return PART_NAMES[role];
}

/** The triad's three tones, root first, from the chord (a 7th is left out). */
const triad = (c: ChordId) => c.tones.slice(0, 3);

function voicing(c: ChordId, kind: 'close' | 'open'): Pitch[] {
  const [root, third, fifth] = triad(c) as [PitchName, PitchName, PitchName];
  if (kind === 'close') {
    const r = pitchAbove(root, 48);
    const base = pitchToMidi(r);
    return [r, pitchAbove(third, base), pitchAbove(fifth, base)];
  }
  const r = pitchAbove(root, 40);
  const base = pitchToMidi(r);
  const f = pitchAbove(fifth, base);
  const r8 = pitchAbove(root, base + 1);
  const t10 = pitchAbove(third, pitchToMidi(r8));
  const f8 = pitchAbove(fifth, pitchToMidi(t10));
  return [r, f, r8, t10, f8];
}

/** The chord a note sounds: the one at its start, or the next one if it starts just before the change. */
function chordFor(spans: readonly ChordSpan[], start: number, length: number): ChordSpan {
  const i = spans.findIndex((s) => start >= s.start && start < s.end);
  const here = spans[i] ?? spans.at(-1);
  if (!here) throw new Error('No chords');
  const next = spans[i + 1];
  if (next && start + length > here.end && here.end - start <= 2) return next;
  return here;
}

/**
 * The chorale's melody: on each onset a chord tone from G4 to G5, the nearest to the last one that isn't the same
 * note (so it moves), starting on the tonic chord's top.
 */
function choraleTops(spans: readonly ChordSpan[], onsets: readonly number[]): Pitch[] {
  let last = 72;
  return onsets.map((at) => {
    const span = chordFor(spans, at, 1);
    const options = triad(span.chord)
      .flatMap((t) => [pitchAbove(t, 67), pitchAbove(t, 74)])
      .filter((p) => pitchToMidi(p) <= 79);
    const moved = options.filter((p) => pitchToMidi(p) !== last);
    const pick = (moved.length ? moved : options).reduce((a, b) =>
      Math.abs(pitchToMidi(b) - last) < Math.abs(pitchToMidi(a) - last) ? b : a,
    );
    last = pitchToMidi(pick);
    return pick;
  });
}

/** The pitches a part plays at one onset. */
function pitchesFor(
  a: Accompaniment,
  part: PatternPart,
  span: ChordSpan,
  index: number,
  top: Pitch | undefined,
): Pitch[] {
  const [root, third, fifth] = triad(span.chord) as [PitchName, PitchName, PitchName];
  switch (part.role) {
    case 'bass': {
      // 0 the root, 1 the fifth above it, 2 the third (the chorale's bass, moving on the off-beats).
      const choice = part.order?.[index % part.order.length] ?? 0;
      const r = pitchAbove(root, 40);
      if (choice === 2) return [pitchAbove(third, pitchToMidi(r))];
      return [choice === 1 ? pitchAbove(fifth, pitchToMidi(r)) : r];
    }
    case 'chord': {
      if (top) {
        // Close under the melody: the other two tones within the octave below it.
        const others = [root, third, fifth].filter((t) => pitchClass(t) !== pitchClass(top));
        const below = others.map((t) => pitchAbove(t, pitchToMidi(top) - 11));
        return [...below.sort((x, y) => pitchToMidi(x) - pitchToMidi(y)), top];
      }
      const r = pitchAbove(root, 60);
      const base = pitchToMidi(r);
      return [r, pitchAbove(third, base), pitchAbove(fifth, base)].sort(
        (x, y) => pitchToMidi(x) - pitchToMidi(y),
      );
    }
    case 'broken': {
      const tones = voicing(span.chord, a.voicing ?? 'close');
      const order = part.order ?? [0];
      return [tones[order[index % order.length] ?? 0] as Pitch];
    }
    default:
      return [];
  }
}

/**
 * The pattern over the chords, part by part, repeated to fill them. Drum parts have notes with no pitches.
 * `muted` parts are left out.
 */
export function realize(
  a: Accompaniment,
  spans: readonly ChordSpan[],
  muted: readonly PatternPart['role'][] = [],
  { neutral = false }: { neutral?: boolean } = {},
): RealizedPart[] {
  const total = spans.at(-1)?.end ?? 0;
  return a.parts
    .filter((p) => !muted.includes(p.role))
    .map((part) => {
      const lengths = partLengths(part, a.steps);
      const raw: { start: number; length: number; index: number }[] = [];
      for (let cycle = 0; cycle * a.steps < total; cycle++)
        part.onsets.forEach((on, i) => {
          const start = cycle * a.steps + on;
          if (start < total)
            raw.push({
              start,
              length: Math.min(lengths[i] ?? 1, total - start),
              index: cycle * part.onsets.length + i,
            });
        });
      const tops =
        a.homorhythmic && part.role === 'chord'
          ? choraleTops(
              spans,
              raw.map((r) => r.start),
            )
          : [];
      const notes: PartNote[] = [];
      raw.forEach((r, n) => {
        if (isDrum(part.role)) {
          notes.push({ start: r.start, length: r.length, pitches: [] });
          return;
        }
        // Cut at chord changes (unless anticipating one), the new chord struck there.
        let at = r.start;
        let left = r.length;
        let first = true;
        while (left > 0) {
          const span = first ? chordFor(spans, at, left) : chordFor(spans, at, 1);
          const length = Math.min(left, span.end - at);
          notes.push({ start: at, length, pitches: pitchesFor(a, part, span, r.index, tops[n]) });
          at += length;
          left -= length;
          first = false;
        }
      });
      return {
        role: part.role,
        name: partName(a, part.role, { neutral }),
        notes,
        ...(part.play ? { play: part.play } : {}),
      };
    });
}

export interface SoundOptions {
  /** 1–127, every note (dynamics). */
  velocity?: number;
  /** Notes held for this share of their length (articulation): 1 legato, about 0.4 staccato. */
  hold?: number;
  /** Semitones up (register). */
  shift?: number;
  /** Seconds from the start. */
  offset?: number;
  voice?: SoundVoice;
}

/** The parts as sound, `bpm` quarter notes a minute. */
export function partsSound(
  parts: readonly RealizedPart[],
  bpm: number,
  opts: SoundOptions = {},
): TimedNote[] {
  const step = 60 / bpm / 4;
  const { velocity = 80, hold = 1, shift = 0, offset = 0 } = opts;
  return parts.flatMap((p) =>
    p.notes.map((n): TimedNote => {
      const base = { start: offset + n.start * step, velocity };
      if (isDrum(p.role))
        return { ...base, midis: [DRUM_NOTES[p.role]], length: step, voice: 'drums' };
      return {
        ...base,
        midis: n.pitches.map((x) => pitchToMidi(x) + shift),
        length: Math.min(n.length, p.play ?? n.length) * step * hold,
        ...(opts.voice ? { voice: opts.voice } : {}),
      };
    }),
  );
}

const VALUE: Record<StepValue, { duration: CpStaffLine['notes'][number]['duration']; dots?: 1 }> = {
  16: { duration: 'w' },
  12: { duration: 'h', dots: 1 },
  8: { duration: 'h' },
  6: { duration: 'q', dots: 1 },
  4: { duration: 'q' },
  3: { duration: '8', dots: 1 },
  2: { duration: '8' },
  1: { duration: '16' },
};

/** Treble if the part's notes lie mostly above middle C. */
function clefOf(notes: readonly PartNote[]): Clef {
  const ms = notes.flatMap((n) => n.pitches.map(pitchToMidi));
  return ms.reduce((s, m) => s + m, 0) / Math.max(1, ms.length) >= 60 ? 'treble' : 'bass';
}

/**
 * The pitched parts on staves, top first, rests in the gaps and ties where a note crosses a beat it can't start
 * on. `labels` puts the numeral under the lowest part's first note of each chord.
 */
export function partsLines(
  parts: readonly RealizedPart[],
  spans: readonly ChordSpan[],
  { numerals = true }: { numerals?: boolean } = {},
): CpStaffLine[] {
  const total = spans.at(-1)?.end ?? 0;
  const pitched = parts
    .filter((p) => !isDrum(p.role))
    .sort((x, y) => {
      const mean = (p: RealizedPart) =>
        p.notes
          .flatMap((n) => n.pitches.map(pitchToMidi))
          .reduce((s, m, _, all) => s + m / all.length, 0);
      return mean(y) - mean(x);
    });
  const lowest = pitched.at(-1);
  return pitched.map((p) => {
    const notes: CpStaffLine['notes'] = [];
    const rest = (start: number, length: number) => {
      for (const v of stepValues(start, length))
        notes.push({ pitch: null, rest: true, ...VALUE[v] });
    };
    let at = 0;
    for (const n of p.notes) {
      if (n.start > at) rest(at, n.start - at);
      const values = stepValues(n.start, n.length);
      const [first, ...also] = n.pitches;
      const label =
        numerals && p === lowest ? spans.find((s) => s.start === n.start)?.numeral : undefined;
      values.forEach((v, i) => {
        notes.push({
          pitch: first ?? null,
          ...(also.length ? { also } : {}),
          ...VALUE[v],
          ...(i < values.length - 1 ? { tie: true } : {}),
          ...(i === 0 && label ? { below: label } : {}),
        });
      });
      at = n.start + n.length;
    }
    if (at < total) rest(at, total - at);
    return { clef: clefOf(p.notes), name: p.name, notes };
  });
}

/** One cycle of the pattern as a step grid: a row a part (but the muted ones), with its onsets. */
export function patternGrid(
  a: Accompaniment,
  muted: readonly PatternPart['role'][] = [],
  { neutral = false }: { neutral?: boolean } = {},
): StepGrid {
  return {
    steps: a.steps,
    rows: a.parts
      .filter((p) => !muted.includes(p.role))
      .map((p) => ({ name: partName(a, p.role, { neutral }), onsets: p.onsets })),
  };
}

/** The chords on a timeline, a span each, for following playback. */
export function chordTimeline(spans: readonly ChordSpan[], bpm: number): Timeline {
  return {
    rows: [
      {
        name: 'Chords',
        spans: spans.map((s) => ({
          start: s.start / 4,
          end: s.end / 4,
          label: s.numeral,
          detail: `${s.numeral} (${s.chord.symbol})`,
        })),
      },
    ],
    length: (spans.at(-1)?.end ?? 0) / 4,
    beatsPerBar: 4,
    secondsPerBeat: 60 / bpm,
  };
}

/**
 * Numbered bars and nothing else, for a heard question (PR 22 re-review): the chords' timeline would give the
 * chorale away (it has two chords a bar, every other pattern one).
 */
export function barTimeline(bars: number, bpm: number): Timeline {
  return {
    rows: [
      {
        name: 'Bars',
        spans: Array.from({ length: bars }, (_, b) => ({
          start: b * 4,
          end: (b + 1) * 4,
          label: `Bar ${String(b + 1)}`,
        })),
      },
    ],
    length: bars * 4,
    beatsPerBar: 4,
    secondsPerBeat: 60 / bpm,
  };
}

/** Everything the pattern player and the drill need for one pattern over one progression in a key. */
export interface TextureExample {
  pattern: Accompaniment;
  key: KeyContext;
  bpm: number;
  spans: ChordSpan[];
  parts: RealizedPart[];
  sound: TimedNote[];
  lines: CpStaffLine[];
  grid: StepGrid;
  timeline: Timeline;
}

export function textureExample(
  id: AccompanimentId,
  progression: string,
  k: KeyContext,
  {
    bpm,
    muted = [],
    neutral = false,
  }: {
    bpm?: number;
    muted?: readonly PatternPart['role'][];
    /** Part names that don't give the pattern away, for a drill's prompt (`partName`). */
    neutral?: boolean;
  } = {},
): TextureExample {
  const pattern = ACCOMPANIMENTS[id];
  const p = textureProgression(progression);
  const spans = chordSpans(pattern.homorhythmic ? p.chorale : p.bars, k);
  const tempo = bpm ?? pattern.bpm;
  const parts = realize(pattern, spans, muted, { neutral });
  return {
    pattern,
    key: k,
    bpm: tempo,
    spans,
    parts,
    sound: partsSound(parts, tempo),
    lines: partsLines(parts, spans),
    grid: patternGrid(pattern, muted, { neutral }),
    timeline: chordTimeline(spans, tempo),
  };
}
