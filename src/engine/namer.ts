/**
 * The Sandbox Live Namer's analysis (PLAN §9 M1): given the notes being held and a key, say what they
 * are: one note (with its scale degree), an interval, or a chord (symbol, inversion, Roman numeral and
 * other readings). The page only displays this.
 */
import { chordQualityName, type ChordId, identifyChord, inversionName } from './chord';
import {
  formatInterval,
  intervalBetween,
  intervalLongName,
  simplifyInterval,
  type SpelledInterval,
} from './interval';
import { degreeNameOf, type KeyContext } from './key';
import { type DegreeName } from './scale';
import { type Pitch, pitchToMidi } from './pitch';
import { romanNumeral, type RomanAnalysis } from './roman';
import { spellNotes } from './spelling';

export interface ChordReading {
  chord: ChordId;
  qualityName: string;
  inversionName: string;
  roman: RomanAnalysis | null;
}

export type NamerResult =
  | { kind: 'empty' }
  | { kind: 'note'; pitches: Pitch[]; degree: DegreeName | null }
  | {
      kind: 'interval';
      pitches: Pitch[];
      interval: SpelledInterval;
      name: string;
      longName: string;
      /** For compound intervals, the simple form ("m3" for m10); null otherwise. */
      simple: string | null;
    }
  | { kind: 'chord'; pitches: Pitch[]; best: ChordReading; alternatives: ChordReading[] }
  /** Three or more notes that don't form a known chord. */
  | { kind: 'notes'; pitches: Pitch[] };

/** How many other readings to list. */
export const MAX_ALTERNATIVES = 4;

function reading(chord: ChordId, key: KeyContext): ChordReading {
  return {
    chord,
    qualityName: chordQualityName(chord.quality),
    inversionName: inversionName(chord),
    roman: romanNumeral(chord, key),
  };
}

export function nameNotes(midis: readonly number[], key: KeyContext): NamerResult {
  const unique = [...new Set(midis)].sort((a, b) => a - b);
  if (unique.length === 0) return { kind: 'empty' };
  const chords = identifyChord(unique, key);
  const best = chords[0];
  if (best) {
    return {
      kind: 'chord',
      pitches: best.pitches,
      best: reading(best, key),
      alternatives: chords.slice(1, 1 + MAX_ALTERNATIVES).map((c) => reading(c, key)),
    };
  }
  const pitches = spellNotes(unique, key).sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
  const [low, high] = pitches;
  if (pitches.length === 1 && low) return { kind: 'note', pitches, degree: degreeNameOf(key, low) };
  if (pitches.length === 2 && low && high) {
    const interval = intervalBetween(low, high);
    return {
      kind: 'interval',
      pitches,
      interval,
      name: formatInterval(interval),
      longName: intervalLongName(interval),
      simple: interval.number > 8 ? formatInterval(simplifyInterval(interval)) : null,
    };
  }
  return { kind: 'notes', pitches };
}
