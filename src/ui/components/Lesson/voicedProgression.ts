/**
 * Helpers for the M6b chromatic-harmony widgets: a progression written as numerals, voiced in four parts with
 * its chromatic chords' tendency tones resolved (engine `voiceAnalysed`), with a label per chord; and a
 * note's scale degree in a key, with ♭ or ♯ when it's altered ("♭6̂").
 */
import {
  degreeNote,
  degreeOfLetter,
  type KeyContext,
  keyLabel,
  sameKey,
} from '../../../engine/key';
import { formatPitch, type Pitch, type PitchName } from '../../../engine/pitch';
import {
  changesKey,
  parseProgression,
  type ProgressionChord,
  voiceAnalysed,
} from '../../../engine/progression';
import { romanLabel } from '../../../exercises/generators/harmony';

/**
 * Each chord's label under the staff. A progression that changes key labels the first chord and each new
 * key ("C: I", "G: V⁷"); a pivot stacks its two readings ("vi" over "G: ii", book §22.4).
 */
export function chordLabels(chords: readonly ProgressionChord[]): string[] {
  if (!changesKey(chords)) return chords.map((c) => romanLabel(c.analysis));
  return chords.map((c, i) => {
    const prev = chords[i - 1];
    const own = romanLabel(c.analysis);
    if (prev && sameKey(prev.key, c.key)) return own;
    const label = `${keyLabel(c.key)} ${own}`;
    return c.pivot && prev ? `${romanLabel(c.pivot.analysis)}\n${label}` : label;
  });
}

export interface VoicedProgression {
  chords: ProgressionChord[];
  voiced: Pitch[][];
  /** Each chord's label, as the Live Namer stacks it ("N⁶", "Ger⁺⁶", "V⁷"). */
  labels: string[];
  /** For screen readers: "N6 (D♭/F): F3 A♭3 D♭4 F4 | …". */
  text: string;
}

export function voicedProgression(
  numerals: readonly string[],
  key: KeyContext,
): VoicedProgression | null {
  const parsed = parseProgression(numerals.join(' '), key);
  if (!parsed.ok) return null;
  const voiced = voiceAnalysed(parsed.chords);
  return {
    chords: parsed.chords,
    voiced,
    labels: chordLabels(parsed.chords),
    text: parsed.chords
      .map((c, i) => `${c.analysis.text}: ${(voiced[i] ?? []).map(formatPitch).join(' ')}`)
      .join(' | '),
  };
}

/** Step lengths for playing a progression: a beat each, the last held. */
export function stepLengths(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? 1.6 : 0.9));
}

const HATS = ['1̂', '2̂', '3̂', '4̂', '5̂', '6̂', '7̂'];

/** "♭6̂": the note's degree in the key, with the alteration from the key's own note. */
export function degreeLabel(key: KeyContext, note: PitchName): string {
  const degree = degreeOfLetter(key, note.letter);
  const change = note.accidental - degreeNote(key, degree).accidental;
  const sign = change === 0 ? '' : change < 0 ? '♭'.repeat(-change) : '♯'.repeat(change);
  return `${sign}${HATS[degree - 1] ?? ''}`;
}
