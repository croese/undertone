/**
 * Runs the voice-leading checker over what has been written so far in a four-part entry (M7): only
 * complete columns (all four voices) are checked, and only motions between neighbouring complete columns,
 * so a half-written chord doesn't produce findings about notes that aren't there yet. Findings come back
 * with the entry's column numbers, and as marks for the staff (errors as wrong, warnings as warning: red and amber).
 */
import { type ChordId, identifyChord } from '../../../engine/chord';
import type { KeyContext } from '../../../engine/key';
import { type RomanAnalysis, romanNumeral } from '../../../engine/roman';
import {
  ALL_RULES,
  checkVoiceLeading,
  type FourVoices,
  type RuleId,
  type Violation,
  VOICE_NAMES,
} from '../../../engine/voiceLeading';
import type { NoteMark } from '../Staff/types';
import type { NctSlots, Slots } from '../SatbEntry/satbModel';

export interface ColumnsCheck {
  violations: Violation[];
  /** By column, then voice (0 bass … 3 soprano). */
  marks: (NoteMark | undefined)[][];
  /** How many columns have all four voices. */
  complete: number;
}

/** Each column's reading, when the caller has them (the numerals of a realization). */
export type Readings = readonly ({ chord: ChordId; analysis: RomanAnalysis } | undefined)[];

export function checkColumns(
  columns: readonly Slots[],
  key: KeyContext,
  rules: readonly RuleId[] = ALL_RULES,
  readings: Readings = [],
  ncts: readonly NctSlots[] = [],
): ColumnsCheck {
  const isComplete = (c: Slots) => c.every((p) => p !== null);
  const violations: Violation[] = [];
  let start = 0;
  while (start < columns.length) {
    if (!isComplete(columns[start] as Slots)) {
      start++;
      continue;
    }
    let end = start;
    while (end + 1 < columns.length && isComplete(columns[end + 1] as Slots)) end++;
    const run = columns.slice(start, end + 1).map((voices, i) => {
      const reading = readings[start + i];
      const e = ncts[start + i];
      return {
        voices: voices as unknown as FourVoices,
        ...(reading ?? {}),
        ...(e?.some((x) => x) ? { ncts: e } : {}),
      };
    });
    for (const v of checkVoiceLeading(run, key, rules)) {
      violations.push({
        ...v,
        chord: v.chord + start,
        ...(v.from !== undefined ? { from: v.from + start } : {}),
      });
    }
    start = end + 1;
  }
  const marks = columns.map((): (NoteMark | undefined)[] => [
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  // Errors win over warnings on a note marked by both.
  for (const v of [...violations].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === 'warning' ? -1 : 1,
  )) {
    const mark: NoteMark = v.severity === 'error' ? 'wrong' : 'warning';
    for (const name of v.voices) {
      const voice = VOICE_NAMES.indexOf(name);
      for (const c of [v.chord, ...(v.from !== undefined ? [v.from] : [])]) {
        const row = marks[c];
        if (row) row[voice] = mark;
      }
    }
  }
  return { violations, marks, complete: columns.filter(isComplete).length };
}

/** A label for each complete column: its Roman numeral in the key, else its chord symbol, else nothing. */
export function labelColumns(columns: readonly Slots[], key: KeyContext): string[] {
  return columns.map((c) => {
    if (!c.every((p) => p !== null)) return '';
    const chord = identifyChord(c, key)[0];
    if (!chord) return '?';
    return romanNumeral(chord, key)?.text ?? chord.symbol;
  });
}
