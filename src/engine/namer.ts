/**
 * The Sandbox Live Namer's analysis (PLAN §9 M1): given the notes being held and a key, say what they
 * are: one note (with its scale degree), an interval, or a chord (symbol, inversion, Roman numeral and
 * other readings). The page only displays this.
 */
import {
  chordQualityName,
  type ChordId,
  type ChordQuality,
  identifyChord,
  inversionName,
  makeChord,
} from './chord';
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
import {
  midiToPitchCandidates,
  mod,
  type Pitch,
  pitchClass,
  type PitchName,
  pitchToMidi,
  spellMidiWithLetter,
} from './pitch';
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
  | {
      kind: 'jazz';
      pitches: Pitch[];
      best: JazzReading;
      alternatives: JazzReading[];
      /** A 6th chord's ordinary name, the first inversion of a seventh chord (C6 = Am7/C); null otherwise. */
      ordinary: ChordReading | null;
    }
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
 * The jazz reading of held notes, when there's no ordinary one: a triad, seventh or sus chord keeps its name and
 * Roman numeral in every inversion. There are two exceptions, the same in every key and on every root: 7(♭5) (see
 * `byBass`), and the first inversion of a complete m7 or ø7 chord, which is a 6th chord standing on its root, as in
 * a jazz chart (C–E–G–A is C6, E♭–G♭–B♭–C is E♭m6), with the inversion (Am7/C, Cø7/E♭) as its first alternative.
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
  if (ordinary && !isSixthOnItsRoot(ordinary)) return null;
  const [best, ...others] = identifyJazz(midis, key);
  if (!best) return null;
  return {
    kind: 'jazz',
    pitches: best.pitches,
    best,
    alternatives: others
      // The ordinary reading says the same as a jazz chord on its root, and more.
      .filter((o) => !ordinary || pitchClass(o.chord.root) !== pitchClass(ordinary.root))
      .filter(
        (o) =>
          !best.rootInBass ||
          o.missing.length === 0 ||
          (o.missing.includes('root') && best.pitches.length <= ROOTLESS_MAX),
      )
      .slice(0, MAX_ALTERNATIVES - (ordinary ? 1 : 0)),
    ordinary: ordinary ? reading(ordinary, key) : null,
  };
}

/** A complete m7 or ø7 in first inversion: the same notes as a 6th or m6 chord on its bass. */
const isSixthOnItsRoot = (c: ChordId) =>
  (c.quality === 'min7' || c.quality === 'hdim7') && c.inversion === 1 && c.missing.length === 0;

/** A symmetric chord on the lowest held note, which `inverted` names as its bass: D7(♭5)/A♭ → A♭7(♭5). */
function onBass(inverted: ChordId, quality: ChordQuality, midis: readonly number[]): ChordId {
  const { bass } = inverted;
  // A white key gets its plain name: E, not F♭.
  const root: PitchName =
    midiToPitchCandidates(60 + pitchClass(bass)).find((p) => p.accidental === 0) ?? bass;
  const chord = makeChord({ letter: root.letter, accidental: root.accidental }, quality);
  const pitches = midis.flatMap((m) => {
    const tone = chord.tones.find((t) => pitchClass(t) === mod(m, 12));
    const p = tone && spellMidiWithLetter(m, tone.letter);
    return p ? [p] : [];
  });
  return { ...chord, pitches };
}

/**
 * Chords that the notes alone can't name, with jazz on: the bass decides, as everywhere in the chapter.
 * - 7(♭5) has the same notes as the 7(♭5) a tritone away. When the lowest note is the root of one of them, that's
 *   the name and the other is the first alternative. (The second exception to keeping the ordinary reading.)
 * - °7 can be named from any of its notes. The ordinary name stays (B°7/F in C minor), with the °7 on the lowest
 *   note among the alternatives.
 */
function byBass(chords: readonly ChordId[], midis: readonly number[], key: KeyContext): ChordId[] {
  const [best, ...others] = chords;
  if (!best) return [];
  if (best.quality === 'dom7b5' && best.inversion === 2)
    return [onBass(best, 'dom7b5', midis), best];
  if (best.quality === 'dom7b5' && best.inversion === 0)
    return [
      best,
      ...identifyChord(midis, key, { everyRoot: true }).filter(
        (c) => c.quality === 'dom7b5' && c.inversion === 2,
      ),
    ];
  if (best.quality === 'dim7' && chords.every((c) => c.inversion !== 0))
    return [best, onBass(best, 'dim7', midis), ...others];
  return [...chords];
}

/** Name held notes. `jazz`: also as the chords of book ch. 31 (the Live Namer's "Jazz chords" switch). */
export function nameNotes(
  midis: readonly number[],
  key: KeyContext,
  { jazz = false }: { jazz?: boolean } = {},
): NamerResult {
  const unique = [...new Set(midis)].sort((a, b) => a - b);
  if (unique.length === 0) return { kind: 'empty' };
  const ordinary = identifyChord(unique, key);
  const asJazz = jazz ? jazzNotes(unique, key, ordinary[0]) : null;
  if (asJazz) return asJazz;
  const chords = jazz ? byBass(ordinary, unique, key) : ordinary;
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
