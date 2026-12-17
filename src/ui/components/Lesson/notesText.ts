/**
 * The note syntax lessons use in MDX props, so examples read naturally in the lesson source:
 * columns separated by spaces, notes sounding together joined with "+".
 * "C4 D4 E4" is a melody; "C4+E4+G4" is one chord; "C4+E4 D4+F4" is two intervals. In four parts, a note may
 * carry a non-chord tone in parentheses: "C3+G3+E4+C5(D5)" (see `parseNote`).
 * Accidentals as ♯ ♭ 𝄪 𝄫 or # b x bb (engine `parsePitch`).
 */
import type { Embellishment } from '../../../engine/embellishment';
import { parsePitch, type Pitch } from '../../../engine/pitch';

/**
 * One note, with a non-chord tone in parentheses (M7b, four-part examples): "E4(F4)" is E4 then F4 on the
 * "and"; "(F4)E4" is F4 on the beat (a suspension, say) resolving to E4.
 */
function parseNote(text: string): { pitch: Pitch; nct: Embellishment | null } {
  const after = /^([^()]+)\(([^()]+)\)$/.exec(text);
  if (after)
    return {
      pitch: parsePitch(after[1] ?? ''),
      nct: { pitch: parsePitch(after[2] ?? ''), onBeat: false },
    };
  const before = /^\(([^()]+)\)([^()]+)$/.exec(text);
  if (before)
    return {
      pitch: parsePitch(before[2] ?? ''),
      nct: { pitch: parsePitch(before[1] ?? ''), onBeat: true },
    };
  return { pitch: parsePitch(text), nct: null };
}

const columnsOf = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((col) => col.split('+').map(parseNote));

/** The notes of each column (the chord tones, without any non-chord tones). */
export function parseColumns(text: string): Pitch[][] {
  return columnsOf(text).map((c) => c.map((n) => n.pitch));
}

/** The non-chord tones of each column, by note (null: none); null when the text has none at all. */
export function parseNcts(text: string): (Embellishment | null)[][] | null {
  const ncts = columnsOf(text).map((c) => c.map((n) => n.nct));
  return ncts.some((c) => c.some((e) => e)) ? ncts : null;
}

/**
 * Labels separated by "|" (so a label can contain spaces): "W|W|H". An "=" stacks a pivot chord's two
 * readings (M6c): "vi=G: ii" shows vi over "G: ii".
 */
export function parseLabels(text: string | undefined): string[] {
  return text ? text.split('|').map((l) => l.trim().replace(/\s*=\s*/g, '\n')) : [];
}

const VOICE_LETTERS = 'BTAS';

/** "2S 3B" → column:voice keys for LabelledStaff (0-based columns, voice 0 = bass). */
export function parseWrong(text: string | undefined): Map<string, 'wrong'> {
  const out = new Map<string, 'wrong'>();
  for (const t of (text ?? '').split(/\s+/).filter(Boolean)) {
    const m = /^(\d+)([SATB])$/.exec(t);
    if (!m) throw new Error(`Bad wrong note "${t}": write chord number and voice, e.g. 2S`);
    out.set(`${String(Number(m[1]) - 1)}:${String(VOICE_LETTERS.indexOf(m[2] ?? ''))}`, 'wrong');
  }
  return out;
}
