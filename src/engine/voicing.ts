/**
 * Simple four-voice block chords for examples that are heard or shown as harmony: the key-setting
 * cadence before a functional ear-training question, and cadence questions (book ch. 7.4).
 *
 * Not the voice-leading checker (M7), but it keeps the rule that matters most to the ear: no parallel
 * (or contrary) perfect 5ths or octaves between any two voices (book ch. 26). The bass takes the chord's
 * bass note in a low register; the three upper voices are in close position. Every chord has a few
 * candidate voicings (bass octave × which note is on top × octave); a shortest-path search (Viterbi)
 * picks the sequence with the lowest cost: a heavy penalty per parallel and per augmented 2nd in a
 * voice (6̂ to the raised 7̂ in minor), then small costs for leaps
 * and for every voice moving the same way as the bass, and a small bonus for soprano and bass moving
 * in contrary motion (IV→V and ii⁶→V then come out the textbook way: upper voices down, bass up). The
 * final chord can be asked to have a given note on top (a perfect authentic cadence needs the tonic
 * in the soprano).
 */
import type { ChordId } from './chord';
import { type Pitch, type PitchName, pitchToMidi, samePitchName, staffStep } from './pitch';

/** Bass between E2 and G3; sopranos between E4 and G5. */
const BASS_RANGE = [40, 55] as const;
const SOPRANO_RANGE = [64, 79] as const;

/** The three upper-voice tones: a triad keeps all three; a seventh chord leaves out its bass note. */
function upperTones(chord: ChordId): PitchName[] {
  if (chord.tones.length === 3) return chord.tones;
  return chord.tones.filter((t) => !samePitchName(t, chord.bass)).slice(0, 3);
}

/** Every close-position voicing of `tones` (each once) with the soprano in range, lowest voice first. */
function closeVoicings(tones: readonly PitchName[]): Pitch[][] {
  const out: Pitch[][] = [];
  for (let top = 0; top < tones.length; top++) {
    for (let octave = 3; octave <= 6; octave++) {
      const soprano: Pitch = { ...(tones[top] as PitchName), octave };
      const s = pitchToMidi(soprano);
      if (s < SOPRANO_RANGE[0] || s > SOPRANO_RANGE[1]) continue;
      const voices = [soprano];
      // Fill downwards: each next tone in order below the one above it.
      for (let i = 1; i < tones.length; i++) {
        const tone = tones[(top - i + tones.length * 2) % tones.length] as PitchName;
        const above = voices[0] as Pitch;
        let p: Pitch = { ...tone, octave: above.octave };
        while (pitchToMidi(p) >= pitchToMidi(above)) p = { ...p, octave: p.octave - 1 };
        voices.unshift(p);
      }
      out.push(voices);
    }
  }
  return out;
}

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

/** The cost of moving from one four-voice chord to the next (lower is better). */
function transitionCost(pa: readonly Pitch[], pb: readonly Pitch[]): number {
  const a = pa.map(pitchToMidi);
  const b = pb.map(pitchToMidi);
  let cost = RULE_PENALTY * (parallelPerfects(a, b) + augmentedSeconds(pa, pb));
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
 * `topOfLast` puts that note on top of the final chord when it's a chord tone.
 */
export function voiceProgression(chords: readonly ChordId[], topOfLast?: PitchName): Pitch[][] {
  if (chords.length === 0) return [];
  const candidates = chords.map((chord, i) => {
    let uppers = closeVoicings(upperTones(chord));
    if (i === chords.length - 1 && topOfLast) {
      const wanted = uppers.filter((v) => samePitchName(v[v.length - 1] as Pitch, topOfLast));
      if (wanted.length > 0) uppers = wanted;
    }
    return bassOptions(chord).flatMap((bass) =>
      uppers.filter((u) => pitchToMidi(u[0] as Pitch) > pitchToMidi(bass)).map((u) => [bass, ...u]),
    );
  });
  const voicings = candidates;
  // Viterbi: best[i][k] = lowest cost of a path ending in candidate k of chord i.
  const first = voicings[0] ?? [];
  let best = first.map((v) => 0.5 * Math.abs(pitchToMidi(v[v.length - 1] as Pitch) - 72));
  const back: number[][] = [];
  for (let i = 1; i < voicings.length; i++) {
    const prev = voicings[i - 1] ?? [];
    const from: number[] = [];
    best = (voicings[i] ?? []).map((v) => {
      let lowest = Infinity;
      let arg = 0;
      prev.forEach((u, k) => {
        const c = (best[k] ?? Infinity) + transitionCost(u, v);
        if (c < lowest) {
          lowest = c;
          arg = k;
        }
      });
      from.push(arg);
      return lowest;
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
