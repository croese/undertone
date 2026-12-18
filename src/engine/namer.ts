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
import { identifyJazz, type JazzReading } from './jazz';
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
  /** A jazz chord (M9a), only when asked for: extensions, alterations, rootless voicings. */
  | { kind: 'jazz'; pitches: Pitch[]; best: JazzReading; alternatives: JazzReading[] }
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

/** A left-hand voicing without its root has four notes at most. */
const ROOTLESS_MAX = 4;

/**
 * The jazz reading of held notes, when it says more than the ordinary one: nothing ordinary fits, or the
 * lowest note is a jazz chord's root (C–E–G–A is C6 in a jazz chart, though Am7/C otherwise). A triad or
 * seventh chord in an inversion keeps its ordinary name and Roman numeral.
 *
 * With the root in the bass the name is hardly in doubt, so the only alternatives worth showing are chords
 * with exactly the same notes (C6 = Am7) and, for up to four notes, the rootless left-hand voicing they may
 * be (B♭–D–E–A for C13), not an inversion that also needs a note left out.
 */
function jazzNotes(
  midis: readonly number[],
  key: KeyContext,
  ordinary?: ChordId,
): NamerResult | null {
  const [best, ...others] = identifyJazz(midis, key);
  if (!best) return null;
  if (ordinary && (!best.rootInBass || ordinary.inversion === 0)) return null;
  return {
    kind: 'jazz',
    pitches: best.pitches,
    best,
    alternatives: others
      .filter(
        (o) =>
          !best.rootInBass ||
          o.missing.length === 0 ||
          (o.missing.includes('root') && best.pitches.length <= ROOTLESS_MAX),
      )
      .slice(0, MAX_ALTERNATIVES),
  };
}

/** Name held notes. `jazz`: also as the chords of book ch. 31 (the Live Namer's "Jazz chords" switch). */
export function nameNotes(
  midis: readonly number[],
  key: KeyContext,
  { jazz = false }: { jazz?: boolean } = {},
): NamerResult {
  const unique = [...new Set(midis)].sort((a, b) => a - b);
  if (unique.length === 0) return { kind: 'empty' };
  const chords = identifyChord(unique, key);
  const best = chords[0];
  const asJazz = jazz ? jazzNotes(unique, key, best) : null;
  if (asJazz) return asJazz;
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
