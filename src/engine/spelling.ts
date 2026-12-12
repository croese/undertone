/**
 * Enharmonic spelling for played notes (PLAN §5, strategy 2: context inference).
 *
 * A keyboard sends MIDI 63 for both D♯ and E♭. When nothing says which was meant (free play in the
 * Sandbox, MIDI entry on the staff), spell it from context:
 * 1. Three or more notes that form a chord → spell as that chord (stacked thirds from its root), see
 *    `identifyChord`.
 * 2. Otherwise each note on its own: the key's diatonic note if there is one; else the conventional
 *    chromatic spelling for that degree (below).
 * With no key, C major's conventions apply (PLAN §5: "or default to C"). Drills that know the expected
 * answer don't use this: they compare MIDI numbers and show the expected spelling (strategy 1).
 */

import { identifyChord } from './chord';
import { C_MAJOR, degreeNote, keyCollection, type KeyContext } from './key';
import { mod, type Pitch, type PitchName, pitchClass, spellMidiWithLetter } from './pitch';

/**
 * Conventional spellings of the five non-diatonic pitch classes, as (scale degree, accidental change).
 * Major: ♭2̂, ♭3̂, ♯4̂, ♭6̂, ♭7̂ (mixture and the raised 4̂ of V/V are the common chromatic notes).
 * Minor (natural minor + raised 6̂/7̂ already count as in the key): ♭2̂ (Neapolitan), ♮3̂ (Picardy
 * third / V/iv), ♯4̂ (V/V).
 */
const CHROMATIC_DEGREES: Record<KeyContext['mode'], Record<number, readonly [number, number]>> = {
  major: { 1: [2, -1], 3: [3, -1], 6: [4, 1], 8: [6, -1], 10: [7, -1] },
  minor: { 1: [2, -1], 4: [3, 1], 6: [4, 1] },
};

/** Spell a pitch class in a key: (63 mod 12 = 3, B♭ major) → E♭; (3, E major) → D♯. */
export function spellPitchClass(pc: number, key: KeyContext = C_MAJOR): PitchName {
  const pcMod = mod(pc, 12);
  const inKey = keyCollection(key).find((n) => pitchClass(n) === pcMod);
  if (inKey) return inKey;
  const semitonesAboveTonic = mod(pcMod - pitchClass(key.tonic), 12);
  // The key collection plus these rules cover all 12 pitch classes in every key (7 + 5 in major,
  // 9 + 3 in minor), so the lookup can't miss.
  const [degree, change] = CHROMATIC_DEGREES[key.mode][semitonesAboveTonic] as readonly [
    number,
    number,
  ];
  const base = degreeNote(key, degree);
  return { letter: base.letter, accidental: base.accidental + change };
}

/** Spell one MIDI note in a key: spellMidi(63, key('B♭','major')) → E♭4. */
export function spellMidi(midi: number, key: KeyContext = C_MAJOR): Pitch {
  const name = spellPitchClass(midi, key);
  return spellMidiWithLetter(midi, name.letter) as Pitch;
}

/**
 * Spell a group of played notes (returned in the same order). Uses the best chord reading when the
 * notes form a chord, otherwise spells each note by the key.
 */
export function spellNotes(midis: readonly number[], key: KeyContext = C_MAJOR): Pitch[] {
  const best = identifyChord(midis, key)[0];
  if (best) {
    return midis.map((m) => {
      const tone = best.tones.find((t) => pitchClass(t) === mod(m, 12)) as PitchName;
      return spellMidiWithLetter(m, tone.letter) as Pitch;
    });
  }
  return midis.map((m) => spellMidi(m, key));
}
