/**
 * Voicing jazz chords (book §31.7, M9a). The **guide tones**, a chord's 3rd and 7th, say what it is; around
 * a circle of fifths (ii–V–I) they move by step or stay. Two kinds of five-note voicing add to them:
 * - **spread**: root, 3rd and 7th lowest (the 3rd below the 7th or above it), the others a 4th or 5th apart on top;
 *   never a 3rd straight above a root below C3, which sounds muddy (G2–B2–F3): the 7th lower, or an octave up;
 * - **close**: the root in the left hand, the other four packed together in the right, the 3rd or 7th lowest.
 * A sus chord's 4th stands in for the 3rd, and a 6th chord's 6th for the 7th.
 *
 * `voiceJazz` voices a whole progression: every chord has a few candidate voicings (which guide tone is lower,
 * which octave), and the path whose upper notes move least is chosen.
 */
import type { JazzChord, JazzMember } from './jazz';
import { memberName } from './jazz';
import {
  mod,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
  spellMidiWithLetter,
} from './pitch';

export type VoicingStyle = 'guide' | 'spread' | 'close';
/** Which guide tone is the lower one. */
export type LowGuide = '3rd' | '7th';

export interface JazzVoicing {
  style: VoicingStyle;
  low: LowGuide;
  /** Lowest first; the root is the bass. */
  notes: Pitch[];
  /** The member each note is: "1", "3", "♭7", "9"… */
  members: string[];
  /** Members left out to keep five notes. */
  omitted: string[];
}

/** Where a member is in `chord.members`. */
const find = (chord: JazzChord, ...numbers: number[]) =>
  chord.members.findIndex((m) => numbers.includes(m.number));

/** The 3rd and 7th, or what stands in for them (sus 4th, 6th): indices into the members, or null. */
export function guideTones(chord: JazzChord): { third: number; seventh: number } | null {
  const third = find(chord, 3) >= 0 ? find(chord, 3) : find(chord, 4);
  const seventh = find(chord, 7) >= 0 ? find(chord, 7) : find(chord, 6);
  return third < 0 || seventh < 0 ? null : { third, seventh };
}

/**
 * The two notes a five-note voicing adds to the root and guide tones: altered notes first, then the 13th, 9th
 * and 11th, and the perfect 5th only when there aren't enough others.
 */
function colours(chord: JazzChord): number[] {
  const guides = guideTones(chord);
  const rank = (m: JazzMember) =>
    m.alter !== 0 ? 0 : (({ 13: 1, 9: 2, 11: 3 } as Record<number, number>)[m.number] ?? 4);
  return chord.members
    .map((m, i) => ({ m, i }))
    .filter(({ m, i }) => m.number !== 1 && i !== guides?.third && i !== guides?.seventh)
    .sort((a, b) => rank(a.m) - rank(b.m))
    .slice(0, 2)
    .map(({ i }) => i);
}

/** The lowest MIDI note above `floor` (or on it) with this pitch class. */
const above = (floor: number, p: PitchName) => floor + mod(pitchClass(p) - floor, 12);

const BASS_LOW = 36; // C2
const BASS_HIGH = 55; // G3
/** Below this root (C3) a 3rd right above it is muddy. A spread voicing with the 3rd lower sits from C3 to B3. */
const CLEAR_THIRD = 48;
/** Where the lowest of the upper notes may go: room for a line to sink by step without jumping (see `CENTRE`). */
const HAND_LOW = 48; // C3
const HAND_HIGH = 69; // A4

/** Every voicing of a chord in a style, in each octave that suits a keyboard. Empty without guide tones. */
export function jazzVoicings(chord: JazzChord, style: VoicingStyle): JazzVoicing[] {
  const guides = guideTones(chord);
  if (!guides) return [];
  const tone = (i: number) => chord.shown[i] as PitchName;
  const extra = style === 'guide' ? [] : colours(chord);
  const out: JazzVoicing[] = [];
  const add = (low: LowGuide, notes: { midi: number; i: number }[]) => {
    const used = new Set(notes.map((n) => n.i));
    out.push({
      style,
      low,
      notes: notes.map((n) => spellMidiWithLetter(n.midi, tone(n.i).letter) as Pitch),
      members: notes.map((n) => memberName(chord.members[n.i] as JazzMember)),
      omitted: chord.members.filter((_, i) => !used.has(i)).map(memberName),
    });
  };
  const highest = style === 'spread' ? CLEAR_THIRD + 11 : BASS_HIGH;
  for (let bass = above(BASS_LOW, chord.root); bass <= highest; bass += 12) {
    for (const low of ['3rd', '7th'] as const) {
      const [first, second] =
        low === '3rd' ? [guides.third, guides.seventh] : [guides.seventh, guides.third];
      if (style === 'spread') {
        const a = above(bass + 1, tone(first));
        const b = above(a + 1, tone(second));
        const third = a - bass <= 4;
        if (third ? bass < CLEAR_THIRD : bass > BASS_HIGH) continue;
        add(low, [
          { midi: bass, i: 0 },
          { midi: a, i: first },
          { midi: b, i: second },
          ...onTop(b, extra, tone),
        ]);
        continue;
      }
      for (let start = above(HAND_LOW, tone(first)); start <= HAND_HIGH; start += 12) {
        if (start <= bass) continue;
        const hand = [second, ...extra]
          .map((i) => ({ midi: above(start + 1, tone(i)), i }))
          .sort((x, y) => x.midi - y.midi);
        add(low, [{ midi: bass, i: 0 }, { midi: start, i: first }, ...hand]);
      }
    }
  }
  return out;
}

/** The colour notes stacked over a spread voicing, in the order whose gaps are nearest a 4th or 5th. */
function onTop(
  top: number,
  extra: readonly number[],
  tone: (i: number) => PitchName,
): { midi: number; i: number }[] {
  const orders = extra.length === 2 ? [extra, [...extra].reverse()] : [extra];
  let best: { midi: number; i: number }[] = [];
  let bestScore = Infinity;
  for (const order of orders) {
    let previous = top;
    let score = 0;
    const notes = order.map((i) => {
      // Not a 2nd above the note below: that would be a close voicing.
      const midi = above(previous + 3, tone(i));
      score += Math.abs(midi - previous - 5.5);
      previous = midi;
      return { midi, i };
    });
    if (score < bestScore) [best, bestScore] = [notes, score];
  }
  return best;
}

const uppers = (v: JazzVoicing) => v.notes.slice(1).map(pitchToMidi);

/** How far the upper notes move, matched from the bottom; a note more or less costs a little. */
export function movement(a: JazzVoicing, b: JazzVoicing): number {
  const [x, y] = [uppers(a), uppers(b)];
  let sum = Math.abs(x.length - y.length) * 2;
  for (let i = 0; i < Math.min(x.length, y.length); i++)
    sum += Math.abs((x[i] as number) - (y[i] as number));
  return sum;
}

/** Semitones moved beyond a whole step, over all the upper notes: one big leap costs more than several steps. */
function jumps(a: JazzVoicing, b: JazzVoicing): number {
  const [x, y] = [uppers(a), uppers(b)];
  return x.reduce((sum, m, i) => sum + Math.max(0, Math.abs(m - (y[i] ?? m)) - 2), 0);
}

/** Comfortable height of the upper notes' middle: near C4–E4 (spread voicings a little lower). */
const CENTRE = { guide: 62, spread: 61, close: 63 };

/**
 * Voice a progression so the upper notes move as little as possible. `start` fixes which guide tone is lower in
 * the first chord. Null if a chord has no 3rd and 7th (or their stand-ins).
 */
export function voiceJazz(
  chords: readonly JazzChord[],
  style: VoicingStyle,
  start?: LowGuide,
): JazzVoicing[] | null {
  type Step = { v: JazzVoicing; cost: number; from: Step | null };
  let layer: Step[] = [];
  for (const [n, chord] of chords.entries()) {
    const options = jazzVoicings(chord, style).filter((v) => n > 0 || !start || v.low === start);
    if (options.length === 0) return null;
    const next = options.map((v): Step => {
      const hand = uppers(v);
      const height = hand.reduce((a, b) => a + b, 0) / hand.length;
      const bass = pitchToMidi(v.notes[0] as Pitch);
      const own = Math.abs(height - CENTRE[style]) * 0.3;
      if (n === 0) return { v, cost: own, from: null };
      let best: Step | null = null;
      let bestCost = Infinity;
      for (const s of layer) {
        const leap = Math.abs(bass - pitchToMidi(s.v.notes[0] as Pitch));
        const cost = s.cost + movement(s.v, v) + jumps(s.v, v) + leap * 0.1 + own;
        if (cost < bestCost) [best, bestCost] = [s, cost];
      }
      return { v, cost: bestCost, from: best };
    });
    layer = next;
  }
  let step: Step | null = layer.reduce<Step | null>(
    (a, b) => (a && a.cost <= b.cost ? a : b),
    null,
  );
  const out: JazzVoicing[] = [];
  for (; step; step = step.from) out.unshift(step.v);
  return out;
}
