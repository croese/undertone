/**
 * Four-voice block chords for everything the app plays or shows as harmony: cadences before ear-training
 * questions, the progression builder, lesson widgets and drills (book ch. 7, 9, 16–23, 26–27).
 *
 * It follows the part-writing rules that the voice-leading checker (`voiceLeading.ts`) checks: no parallel
 * (or contrary) perfect 5ths or octaves between any two voices (book §26.3), no augmented 2nd in a voice
 * (6̂ to the raised 7̂ in minor), the 7th of every seventh chord falling by step (§27.1), no doubled bass in a
 * first-inversion triad and no doubled root in a diminished one (so V⁶ and vii° never double the leading
 * tone, §26.8). The bass takes the chord's bass note in a low register; the three upper voices are every
 * arrangement of chord tones with the soprano in range and adjacent upper voices within an octave. A
 * shortest-path search (Viterbi) picks the sequence with the lowest cost: a heavy penalty per broken rule,
 * then costs for doubling (a doubled root is the norm), for leaps and for every voice moving the same way as
 * the bass, and a small bonus for soprano and bass moving in contrary motion (IV→V and ii⁶→V then come out the
 * textbook way: upper voices down, bass up). The final chord can be asked to have a given note on top (a
 * perfect authentic cadence needs the tonic in the soprano).
 *
 * Tendency tones (book ch. 17–18): given a chord's leading tone and 7th, the voicing never doubles
 * either, resolves the leading tone up by step when it's in the bass or soprano, and moves the 7th down
 * by step. V7 → I with the leading tone on top ends on a tonic chord without its 5th.
 */
import { type ChordId, isAugmentedSixth, isSeventhChord, makeChord } from './chord';
import { type KeyContext, keyId } from './key';
import { type Pitch, type PitchName, pitchToMidi, samePitchName, staffStep } from './pitch';
import { tonicizable } from './roman';

/** Bass between E2 and A3; sopranos between E4 and G5. */
const BASS_RANGE = [40, 57] as const;
const SOPRANO_RANGE = [64, 79] as const;
/** The highest tenor (G4) and alto (D5) notes. */
const TENOR_TOP = 67;
const ALTO_TOP = 74;

/** Every octave of the chord's bass note in range (some notes have two). */
function bassOptions(chord: ChordId): Pitch[] {
  return [1, 2, 3, 4]
    .map((octave): Pitch => ({ ...chord.bass, octave }))
    .filter((p) => pitchToMidi(p) >= BASS_RANGE[0] && pitchToMidi(p) <= BASS_RANGE[1]);
}

/** Perfect 5th or octave/unison (compound included) between two voices, as a class, else null. */
function perfectClass(lower: number, upper: number): 0 | 7 | null {
  const ic = (((upper - lower) % 12) + 12) % 12;
  return ic === 0 ? 0 : ic === 7 ? 7 : null;
}

/**
 * Consecutive perfect 5ths or octaves between any two voices from one chord to the next: the same
 * perfect interval twice while the voices move (in parallel or contrary motion). Voices are given low
 * to high, bass first. Exported for tests and the M7 checker to build on.
 */
export function parallelPerfects(a: readonly number[], b: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      const [a1, a2, b1, b2] = [a[i], a[j], b[i], b[j]] as [number, number, number, number];
      if (a1 === b1 && a2 === b2) continue; // both held: no motion
      const before = perfectClass(a1, a2);
      if (before !== null && before === perfectClass(b1, b2)) count++;
    }
  }
  return count;
}

/**
 * Voices that move by an augmented 2nd (one letter, three half steps: F→G♯ in a minor). Melodic
 * augmented 2nds are avoided in common-practice part writing (book ch. 26); in minor they appear
 * whenever 6̂ moves to the raised 7̂, as in iv→V or VI→V. Needs spelled pitches: F→A♭ is a 3rd.
 */
export function augmentedSeconds(a: readonly Pitch[], b: readonly Pitch[]): number {
  let count = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const [p, q] = [a[i] as Pitch, b[i] as Pitch];
    if (
      Math.abs(staffStep(q) - staffStep(p)) === 1 &&
      Math.abs(pitchToMidi(q) - pitchToMidi(p)) === 3
    )
      count++;
  }
  return count;
}

/** Each forbidden motion costs far more than any amount of ordinary movement. */
const RULE_PENALTY = 1000;

/** A chord's tendency tones: the leading tone (to its target's root) and the chordal 7th. */
export interface Tendency {
  /** Never doubled; rises by step in the bass or soprano. */
  leadingTone?: PitchName;
  /** Never doubled; falls by step. Also ♭6̂ of an augmented sixth. */
  seventh?: PitchName;
  /** The note this chord usually doubles, when it isn't the root (the bass of N⁶, 4̂). */
  doubled?: PitchName;
  /**
   * A lowered note that shouldn't rise chromatically in an upper voice (the Neapolitan's ♭2̂ to ♮2̂, book
   * §20.1): it falls, or stays.
   */
  lowered?: PitchName;
}

/**
 * An augmented sixth chord's tendencies (book §21.1): ♯4̂ rises and ♭6̂ falls, both to 5̂, and neither is
 * doubled.
 */
export function augmentedSixthTendency(chord: ChordId): Tendency {
  return { leadingTone: chord.tones[chord.tones.length - 1], seventh: chord.tones[0] };
}

/**
 * The tendency tones of a dominant-function chord: the 3rd of a major triad or dominant 7th (V, V7, and
 * secondary dominants), the root of a diminished triad or seventh chord (vii°, vii°7, viiø7), and the 7th
 * of any seventh chord.
 */
export function dominantTendency(chord: ChordId): Tendency {
  const rootIsLeading =
    chord.quality === 'dim' || chord.quality === 'dim7' || chord.quality === 'hdim7';
  return {
    leadingTone: rootIsLeading ? chord.tones[0] : chord.tones[1],
    ...(isSeventhChord(chord.quality) && chord.tones[3] ? { seventh: chord.tones[3] } : {}),
  };
}

/**
 * Every arrangement of chord tones in three upper voices above `bass`: soprano in range, no two adjacent
 * upper voices more than an octave apart, no crossing. The four voices hold the root, the 3rd and any 7th;
 * only a root-position chord may leave out its 5th (an augmented sixth never leaves out a note).
 */
function upperArrangements(chord: ChordId, bass: Pitch): Pitch[][] {
  const out: Pitch[][] = [];
  const low = pitchToMidi(bass);
  const below = (above: Pitch): Pitch[] =>
    chord.tones.flatMap((tone) => {
      for (let octave = above.octave; octave >= above.octave - 1; octave--) {
        const p: Pitch = { ...tone, octave };
        const m = pitchToMidi(p);
        if (m < pitchToMidi(above) && pitchToMidi(above) - m <= 12 && m > low) return [p];
      }
      return [];
    });
  for (const tone of chord.tones) {
    for (let octave = 3; octave <= 6; octave++) {
      const soprano: Pitch = { ...tone, octave };
      const s = pitchToMidi(soprano);
      if (s < SOPRANO_RANGE[0] || s > SOPRANO_RANGE[1]) continue;
      for (const alto of below(soprano)) {
        for (const tenor of below(alto)) {
          // Each voice in its range (voiceLeading.ts, Open Music Theory §1.19).
          if (pitchToMidi(tenor) > TENOR_TOP || pitchToMidi(alto) > ALTO_TOP) continue;
          const voices = [bass, tenor, alto, soprano];
          const has = (t: PitchName | undefined) =>
            t !== undefined && voices.some((v) => samePitchName(v, t));
          const required = [chord.tones[0], chord.tones[1], chord.tones[3]];
          if (!required.every((t) => t === undefined || has(t))) continue;
          const complete = chord.inversion > 0 || isAugmentedSixth(chord.quality);
          if (complete && !chord.tones.every((t) => has(t))) continue;
          out.push([tenor, alto, soprano]);
        }
      }
    }
  }
  return out;
}

/** Is `upper` a diminished 5th (compound or not) above `lower`: five letters, six half steps? */
function diminishedFifthAbove(lower: Pitch, upper: Pitch): boolean {
  const letters = (((staffStep(upper) - staffStep(lower)) % 7) + 7) % 7;
  const semis = (((pitchToMidi(upper) - pitchToMidi(lower)) % 12) + 12) % 12;
  return letters === 4 && semis === 6;
}

/** How often a pitch name sounds in a chord. */
const countOf = (voices: readonly Pitch[], name: PitchName) =>
  voices.filter((v) => samePitchName(v, name)).length;

/**
 * The cost of a voicing on its own, with tendencies: a doubled leading tone or 7th breaks a rule; a
 * missing 5th, or a doubled 3rd or 5th, costs a little (a doubled root is the norm), a doubled 3rd in a
 * major or minor triad more.
 */
function doublingCost(chord: ChordId, voices: readonly Pitch[], tendency?: Tendency): number {
  let cost = 0;
  for (const t of [tendency?.leadingTone, tendency?.seventh]) {
    if (t && countOf(voices, t) > 1) cost += RULE_PENALTY;
  }
  const [root, third, fifth] = chord.tones;
  if (tendency?.doubled) return cost + (countOf(voices, tendency.doubled) > 1 ? 0 : 6);
  const stable = chord.quality === 'maj' || chord.quality === 'min';
  if (chord.tones.length === 3) {
    // A first-inversion triad doesn't double its bass (the 3rd: in V⁶ the leading tone); a diminished triad
    // doubles its 3rd, never its root (in vii° the leading tone). Book §26.8, §26.12.
    if (chord.inversion === 1 && stable && countOf(voices, chord.bass) > 1) cost += 50;
    if (chord.quality === 'dim' && root && countOf(voices, root) > 1) cost += 50;
  }
  if (fifth && countOf(voices, fifth) === 0) cost += 3;
  // A major or minor triad's 3rd is the last note to double (a major one's is often a leading tone); a
  // diminished triad's 3rd is the usual one to double (vii°⁶).
  if (third && countOf(voices, third) > 1) cost += stable ? 8 : 2;
  if (fifth && countOf(voices, fifth) > 1) cost += 1;
  return cost;
}

/**
 * The cost of how a chord's tendency tones move to the next chord: the 7th must fall by step; the leading
 * tone must rise by step in an outer voice, and should in an inner one. With the leading tone in the bass,
 * a voice a diminished 5th above it (4̂ of the target, the 5th of vii°) must fall by step too: rising, it
 * would turn the d5 into a perfect 5th with the bass.
 */
function tendencyCost(pa: readonly Pitch[], pb: readonly Pitch[], tendency?: Tendency): number {
  if (!tendency) return 0;
  let cost = 0;
  const bass = pa[0];
  const leadingBass =
    bass !== undefined &&
    tendency.leadingTone !== undefined &&
    samePitchName(bass, tendency.leadingTone);
  pa.forEach((p, i) => {
    const q = pb[i];
    if (!q) return;
    const move = pitchToMidi(q) - pitchToMidi(p);
    if (tendency.seventh && samePitchName(p, tendency.seventh) && !(move === -1 || move === -2)) {
      cost += RULE_PENALTY;
    }
    if (
      tendency.leadingTone &&
      samePitchName(p, tendency.leadingTone) &&
      !(move === 1 || move === 2)
    ) {
      cost += i === 0 || i === pa.length - 1 ? RULE_PENALTY : 3;
    }
    if (
      tendency.lowered &&
      i > 0 &&
      samePitchName(p, tendency.lowered) &&
      move === 1 &&
      q.letter === p.letter
    ) {
      cost += 40;
    }
    if (leadingBass && i > 0 && diminishedFifthAbove(bass, p) && !(move === -1 || move === -2)) {
      cost += RULE_PENALTY;
    }
  });
  return cost;
}

/** A candidate voicing with its MIDI numbers and staff steps worked out once (the search compares many pairs). */
interface Numbered {
  pitches: Pitch[];
  midi: number[];
  steps: number[];
}

const number = (pitches: Pitch[]): Numbered => ({
  pitches,
  midi: pitches.map(pitchToMidi),
  steps: pitches.map(staffStep),
});

/** Half steps in a major or perfect interval of 0–6 letter steps (unison to 7th). */
const NATURAL_SIZE = [0, 2, 4, 5, 7, 9, 11];

/**
 * Voices that move by an augmented interval: an augmented 2nd (6̂ to the raised 7̂ in minor), an augmented 4th
 * (F2 up to B2 in IV–vii°) and so on (book §26.5). A chromatic half step in one voice (G to G♯) is an augmented
 * unison, and is fine.
 */
function augmentedLeaps(a: Numbered, b: Numbered): number {
  let count = 0;
  for (let i = 0; i < Math.min(a.midi.length, b.midi.length); i++) {
    const letters = Math.abs((b.steps[i] as number) - (a.steps[i] as number));
    if (letters === 0) continue;
    const semis = Math.abs((b.midi[i] as number) - (a.midi[i] as number));
    const size = (NATURAL_SIZE[letters % 7] as number) + 12 * Math.floor(letters / 7);
    if (semis > size) count++;
  }
  return count;
}

/** The cost of moving from one four-voice chord to the next (lower is better). */
function transitionCost(na: Numbered, nb: Numbered): number {
  const [a, b] = [na.midi, nb.midi];
  let cost = RULE_PENALTY * (parallelPerfects(a, b) + augmentedLeaps(na, nb));
  const moves = b.map((m, i) => m - (a[i] ?? m));
  const bassMove = moves[0] ?? 0;
  // Upper voices: move little; leaps beyond a major 3rd cost extra.
  for (const move of moves.slice(1)) {
    const size = Math.abs(move);
    cost += size + (size > 4 ? 2 * (size - 4) : 0);
  }
  cost += 0.25 * Math.abs(bassMove);
  if (bassMove !== 0) {
    // Everything moving with the bass sounds (and often is) parallel; the soprano against it is better.
    if (moves.slice(1).every((m) => Math.sign(m) === Math.sign(bassMove))) cost += 6;
    if (Math.sign(moves[moves.length - 1] ?? 0) === -Math.sign(bassMove)) cost -= 2;
  }
  return cost;
}

/**
 * Voice a progression: each chord as [bass, tenor, alto, soprano], low to high.
 * `topOfLast` puts that note on top of the final chord when it's a chord tone. `tendencies` (one entry per
 * chord, or undefined) gives chords whose leading tone and 7th must resolve (see `dominantTendency`).
 */
export function voiceProgression(
  chords: readonly ChordId[],
  topOfLast?: PitchName,
  tendencies?: readonly (Tendency | undefined)[],
): Pitch[][] {
  if (chords.length === 0) return [];
  // Without tendencies from the caller, the 7th of any seventh chord still falls by step (book §27.1).
  const tendencyOf = chords.map(
    (chord, i): Tendency | undefined =>
      tendencies?.[i] ??
      (isSeventhChord(chord.quality) && !isAugmentedSixth(chord.quality) && chord.tones[3]
        ? { seventh: chord.tones[3] }
        : undefined),
  );
  const candidates = chords.map((chord, i) => {
    const all = bassOptions(chord).flatMap((bass) =>
      upperArrangements(chord, bass).map((u) => [bass, ...u]),
    );
    if (i === chords.length - 1 && topOfLast) {
      const wanted = all.filter((v) => samePitchName(v[v.length - 1] as Pitch, topOfLast));
      if (wanted.length > 0) return wanted;
    }
    return all;
  });
  const numbered = candidates.map((list) => list.map(number));
  const nodeCost = (i: number, v: readonly Pitch[]) =>
    doublingCost(chords[i] as ChordId, v, tendencyOf[i]);
  // Viterbi: best[i][k] = lowest cost of a path ending in candidate k of chord i.
  const first = candidates[0] ?? [];
  let best = first.map(
    (v) => 0.5 * Math.abs(pitchToMidi(v[v.length - 1] as Pitch) - 72) + nodeCost(0, v),
  );
  const back: number[][] = [];
  for (let i = 1; i < candidates.length; i++) {
    const prev = numbered[i - 1] ?? [];
    const from: number[] = [];
    const tendency = tendencyOf[i - 1];
    best = (numbered[i] ?? []).map((v) => {
      let lowest = Infinity;
      let arg = 0;
      prev.forEach((u, k) => {
        const c =
          (best[k] ?? Infinity) +
          transitionCost(u, v) +
          (tendency ? tendencyCost(u.pitches, v.pitches, tendency) : 0);
        if (c < lowest) {
          lowest = c;
          arg = k;
        }
      });
      from.push(arg);
      return lowest + nodeCost(i, v.pitches);
    });
    back.push(from);
  }
  let k = best.indexOf(Math.min(...best));
  const path: number[] = [k];
  for (let i = back.length - 1; i >= 0; i--) {
    k = back[i]?.[k] ?? 0;
    path.unshift(k);
  }
  return path.map((index, i) => candidates[i]?.[index] ?? []);
}

/**
 * The target a secondary chord resolves to (book 17.4, 18.3): the target chord in root position, or after
 * a ⁴₂ chord the inversion its 7th, in the bass, falls to by step: a dominant's 7th to the target's 3rd
 * (V⁴₂/x → x⁶), a leading-tone chord's 7th to the target's 5th (vii°⁴₂/x → x⁶₄). vii°⁶₅/x and viiø⁶₅/x go
 * to x⁶.
 */
export function secondaryResolution(
  key: KeyContext,
  targetDegree: number,
  chord: ChordId,
): ChordId {
  const target = tonicizable(key, targetDegree);
  if (!target) throw new RangeError(`Degree ${String(targetDegree)} can't be tonicized`);
  const leadingToneChord = chord.quality === 'dim7' || chord.quality === 'hdim7';
  // A leading-tone ⁶₅ has its 7th a 5th over its bass (2̂ and 6̂ or ♭6̂ of the target). Both falling by step to
  // x would make parallel 5ths (viiø) or a diminished 5th moving to a perfect one (vii°), so the bass rises
  // to the target's 3rd instead.
  if (leadingToneChord && chord.inversion === 1) return makeChord(target.root, target.quality, 1);
  if (chord.inversion !== 3) return target;
  return makeChord(target.root, target.quality, leadingToneChord ? 2 : 1);
}

/** Resolutions already voiced: the search depends only on the key, the target and the chord. */
const resolutionCache = new Map<string, Pitch[][]>();

/** A secondary chord and its target, voiced so the leading tone and 7th resolve. */
export function voiceSecondaryResolution(
  key: KeyContext,
  targetDegree: number,
  chord: ChordId,
): Pitch[][] {
  const cacheKey = `${keyId(key)}|${String(targetDegree)}|${chord.symbol}|${String(chord.inversion)}`;
  let voiced = resolutionCache.get(cacheKey);
  if (!voiced) {
    voiced = voiceProgression([chord, secondaryResolution(key, targetDegree, chord)], undefined, [
      dominantTendency(chord),
      undefined,
    ]);
    resolutionCache.set(cacheKey, voiced);
  }
  // Copies, so a caller can't change the cached voicing.
  return voiced.map((c) => c.map((p) => ({ ...p })));
}
