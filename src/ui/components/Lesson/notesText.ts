/**
 * The note syntax lessons use in MDX props, so examples read naturally in the lesson source:
 * columns separated by spaces, notes sounding together joined with "+".
 * "C4 D4 E4" is a melody; "C4+E4+G4" is one chord; "C4+E4 D4+F4" is two intervals.
 * Accidentals as ♯ ♭ 𝄪 𝄫 or # b x bb (engine `parsePitch`).
 */
import { parsePitch, type Pitch } from '../../../engine/pitch';

export function parseColumns(text: string): Pitch[][] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((col) => col.split('+').map((n) => parsePitch(n)));
}

/**
 * Labels separated by "|" (so a label can contain spaces): "W|W|H". An "=" stacks a pivot chord's two
 * readings (M6c): "vi=G: ii" shows vi over "G: ii".
 */
export function parseLabels(text: string | undefined): string[] {
  return text ? text.split('|').map((l) => l.trim().replace(/\s*=\s*/g, '\n')) : [];
}
