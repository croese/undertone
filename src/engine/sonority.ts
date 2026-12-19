/**
 * Chords of the early 20th century (book ch. 32, M9b):
 * - stacks of 3rds, 4ths, 5ths or 2nds (tertian, quartal, quintal, secundal), built in a key or read from notes;
 * - polychords: two chords at once, one over the other;
 * - planing: a chord shape moving in parallel, exactly (every chord the same type) or within the key.
 */
import { type ChordId, identifyChord, parseChordSymbol, voiceChord } from './chord';
import { intervalBetween, transpose } from './interval';
import { identifyJazz } from './jazz';
import { isInKey, keyCollection, type KeyContext } from './key';
import {
  formatPitchName,
  letterAt,
  letterIndex,
  midiToPitchCandidates,
  mod,
  type Pitch,
  type PitchName,
  pitchAtStep,
  pitchToMidi,
  staffStep,
} from './pitch';

export type StackKind = 'tertian' | 'quartal' | 'quintal' | 'secundal';

export const STACKS: Record<StackKind, { interval: number; name: string; of: string }> = {
  tertian: { interval: 3, name: 'Tertian', of: '3rds' },
  quartal: { interval: 4, name: 'Quartal', of: '4ths' },
  quintal: { interval: 5, name: 'Quintal', of: '5ths' },
  secundal: { interval: 2, name: 'Secundal', of: '2nds' },
};
export const STACK_KINDS = Object.keys(STACKS) as StackKind[];

/** The key's note on a staff step: step 28 in D major is C♯4. */
export function keyNoteAt(k: KeyContext, step: number): Pitch {
  const letter = letterAt(mod(step, 7));
  const note = keyCollection(k).find((n) => n.letter === letter);
  return pitchAtStep(step, note?.accidental ?? 0);
}

/** `count` notes of a key stacked upwards from a note of it, all the same interval by name. */
export function buildStack(k: KeyContext, bass: Pitch, kind: StackKind, count: number): Pitch[] {
  const size = STACKS[kind].interval - 1;
  return Array.from({ length: count }, (_, i) => keyNoteAt(k, staffStep(bass) + i * size));
}

/**
 * The same notes restacked (the book's §32.5 exercise): the order that puts every neighbour a 3rd, 4th, 5th or
 * 2nd apart, from the given octave. Null when they can't be, one letter each in an unbroken chain.
 */
export function restack(
  names: readonly PitchName[],
  kind: StackKind,
  octave: number,
): Pitch[] | null {
  const size = STACKS[kind].interval - 1;
  const at = (letter: number) => names.find((n) => letterIndex(n.letter) === mod(letter, 7));
  for (const start of names) {
    const chain = names.map((_, i) => at(letterIndex(start.letter) + i * size));
    if (!chain.every((n) => n !== undefined) || new Set(chain).size !== names.length) continue;
    const step = staffStep({ ...start, octave });
    return chain.map((n, i) => pitchAtStep(step + i * size, n.accidental));
  }
  return null;
}

/**
 * What notes are stacked in, from the intervals between neighbours, lowest first. `all`: every one of them; else
 * more than half ("entirely or mostly", §32.3). Null when no interval has a majority.
 */
export function readStack(notes: readonly Pitch[]): { kind: StackKind; all: boolean } | null {
  const sizes = notes.slice(1).map((n, i) => staffStep(n) - staffStep(notes[i] as Pitch) + 1);
  if (sizes.length < 2) return null;
  for (const kind of STACK_KINDS) {
    const count = sizes.filter((s) => s === STACKS[kind].interval).length;
    if (count * 2 > sizes.length) return { kind, all: count === sizes.length };
  }
  return null;
}

/** "E–A is a 4th, A–D is a 4th": the neighbours' intervals by name ("P4", "A4"). */
export function neighbourIntervals(notes: readonly Pitch[]): string[] {
  return notes.slice(1).map((n, i) => {
    const { quality, number } = intervalBetween(notes[i] as Pitch, n);
    return `${quality}${String(number)}`;
  });
}

// ── Polychords ────────────────────────────────────────────────────────────────────────────────────

export interface Polychord {
  upper: ChordId;
  lower: ChordId;
  lowerNotes: Pitch[];
  upperNotes: Pitch[];
}

/**
 * Two chords by symbol, the lower all below middle C and the upper above it, so each has its own staff. A symbol may have a bass ("D/F♯") to
 * turn that chord over; a polychord's name leaves that out (§32.4).
 */
export function makePolychord(upperSymbol: string, lowerSymbol: string): Polychord {
  const [upper, lower] = [parseChordSymbol(upperSymbol), parseChordSymbol(lowerSymbol)];
  let lowerNotes = voiceChord(lower, 3);
  if (pitchToMidi(lowerNotes.at(-1) as Pitch) >= 60) lowerNotes = voiceChord(lower, 2);
  const top = pitchToMidi(lowerNotes.at(-1) as Pitch);
  let octave = 4;
  let upperNotes = voiceChord(upper, octave);
  while (pitchToMidi(upperNotes[0] as Pitch) <= top) upperNotes = voiceChord(upper, ++octave);
  return { upper, lower, lowerNotes, upperNotes };
}

/** A chord's symbol without its bass: polychords don't name inversions. */
export const rootSymbol = (c: ChordId): string => c.symbol.split('/')[0] ?? c.symbol;

/** In words, since the symbol is a fraction: "D over C". */
export const polychordName = (p: Polychord): string =>
  `${rootSymbol(p.upper)} over ${rootSymbol(p.lower)}`;

// ── Planing (parallelism) ─────────────────────────────────────────────────────────────────────────

const plain = (p: Pitch): Pitch =>
  Math.abs(p.accidental) < 2 ? p : (midiToPitchCandidates(pitchToMidi(p))[0] ?? p);

/** The shape moved so its top note follows the melody, every note by the same interval: one chord type throughout. */
export function planeExactly(shape: readonly Pitch[], melody: readonly Pitch[]): Pitch[][] {
  const top = shape.at(-1) as Pitch;
  return melody.map((m) => {
    const up = pitchToMidi(m) >= pitchToMidi(top);
    const by = up ? intervalBetween(top, m) : intervalBetween(m, top);
    return shape.map((p) => plain(transpose(p, by, up ? 'up' : 'down')));
  });
}

/** The shape moved along the key's scale under the melody: every note stays in the key, so chord types change. */
export function planeInKey(
  shape: readonly Pitch[],
  melody: readonly Pitch[],
  k: KeyContext,
): Pitch[][] {
  const top = staffStep(shape.at(-1) as Pitch);
  return melody.map((m) => shape.map((p) => keyNoteAt(k, staffStep(p) + staffStep(m) - top)));
}

/** How a row of chords moves: 'exact' or 'inKey' planing, or null when the voices don't move together. */
export function readPlaning(chords: readonly (readonly Pitch[])[]): 'exact' | 'inKey' | null {
  const moves = (value: (p: Pitch) => number) =>
    chords.slice(1).every((c, i) => {
      const before = chords[i] ?? [];
      const by = c.map((p, v) => value(p) - value(before[v] ?? p));
      return c.length === before.length && by.every((b) => b === by[0]);
    });
  if (chords.length < 2) return null;
  return moves(pitchToMidi) ? 'exact' : moves(staffStep) ? 'inKey' : null;
}

/** Every note in the key, and somewhere in each chord two neighbouring notes of the scale (§32.2). */
export function isPandiatonic(chords: readonly (readonly Pitch[])[], k: KeyContext): boolean {
  return chords.every((c) => {
    const letters = new Set(c.map((p) => letterIndex(p.letter)));
    return c.every((p) => isInKey(p, k)) && [...letters].some((l) => letters.has((l + 1) % 7));
  });
}

/**
 * The symbol of a triad, seventh or ninth chord stacked on its root: "G", "Am7", "G9". A minor 9th the jazz list has no
 * chord for is added to the seventh chord's symbol: "Bm7(♭5,♭9)", the ninth chord on 7 of a major key. Anything else
 * gets its notes, never a bare root, which would read as a major triad.
 */
export function stackSymbol(notes: readonly Pitch[]): string {
  const midis = notes.map(pitchToMidi);
  const root = notes[0];
  if (!root) return '';
  const spelled = notes.map(formatPitchName).join(' ');
  if (notes.length < 5)
    return identifyChord(notes).find((c) => c.inversion === 0)?.symbol ?? spelled;
  const suffixOf = (m: readonly number[]) =>
    identifyJazz(m).find((r) => r.rootInBass && r.missing.length === 0)?.chord.suffix;
  const whole = suffixOf(midis);
  if (whole !== undefined) return formatPitchName(root) + whole;
  const seventh = suffixOf(midis.slice(0, 4));
  const flatNinth = notes.length === 5 && (midis[4] as number) - (midis[0] as number) === 13;
  if (seventh === undefined || !flatNinth) return spelled;
  const suffix = seventh.endsWith(')') ? `${seventh.slice(0, -1)},♭9)` : `${seventh}(♭9)`;
  return formatPitchName(root) + suffix;
}
