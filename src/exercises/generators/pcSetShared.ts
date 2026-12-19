/** What the three set-theory generators share (M9c): random sets, and sets on the staff. */
import type { Pitch } from '../../engine/pitch';
import { pitchToMidi } from '../../engine/pitch';
import { risingPitches } from '../../engine/setTheory';
import { type Rng, shuffle } from '../framework/rng';
import type { Notation, NotationMark } from '../framework/types';

const ALL_PCS = Array.from({ length: 12 }, (_, i) => i);

/** `size` different pitch classes, in random order. */
export function randomPcs(rng: Rng, size: number): number[] {
  return shuffle(rng, ALL_PCS).slice(0, size);
}

/**
 * The notes with any natural before a sharp or flat on its letter: after one, you couldn't tell whether the accidental
 * still held. Otherwise the order stays.
 */
export function naturalsFirst(notes: readonly Pitch[]): Pitch[] {
  const out = [...notes];
  for (let i = 0; i < out.length; i++) {
    const a = out[i] as Pitch;
    const j = out.findIndex((b, k) => k > i && b.letter === a.letter && b.accidental === 0);
    if (a.accidental !== 0 && j > i) [out[i], out[j]] = [out[j] as Pitch, a];
  }
  return out;
}

/** Notes one after another on a treble staff. */
export function line(notes: readonly Pitch[], mark?: NotationMark): Notation {
  return { clef: 'treble', columns: notes.map((pitch) => ({ notes: [{ pitch, mark }] })) };
}

/** A set's notes rising from its first, and their sound: one by one, then together. */
export function risingLine(pcs: readonly number[], mark?: NotationMark) {
  const notes = risingPitches(pcs);
  const midis = notes.map(pitchToMidi);
  return { answer: line(notes, mark), audio: [...midis.map((m) => [m]), midis] };
}
