/**
 * Simple four-voice block chords for examples that are heard or shown as harmony: the key-setting
 * cadence before a functional ear-training question, and cadence questions (book ch. 7.4).
 *
 * Not the voice-leading checker (M7): this only aims for something that sounds and looks like a
 * textbook progression. The bass takes the chord's bass note in a low register; the three upper
 * voices are in close position, every upper voice within an octave, and each chord's upper voices are
 * chosen to move as little as possible into the next. The final chord can be asked to have a given
 * note on top (a perfect authentic cadence needs the tonic in the soprano).
 */
import type { ChordId } from './chord';
import { type Pitch, type PitchName, pitchToMidi, samePitchName } from './pitch';

/** Bass between E2 and D♯3 at most a sixth from the previous one; sopranos between E4 and G5. */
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

function bassFor(chord: ChordId, previous: Pitch | undefined): Pitch {
  const options = [1, 2, 3]
    .map((octave): Pitch => ({ ...chord.bass, octave }))
    .filter((p) => pitchToMidi(p) >= BASS_RANGE[0] && pitchToMidi(p) <= BASS_RANGE[1]);
  const target = previous ? pitchToMidi(previous) : 48;
  return options.reduce((best, p) =>
    Math.abs(pitchToMidi(p) - target) < Math.abs(pitchToMidi(best) - target) ? p : best,
  );
}

const distance = (a: readonly Pitch[], b: readonly Pitch[]) =>
  a.reduce((sum, p, i) => sum + Math.abs(pitchToMidi(p) - pitchToMidi(b[i] ?? p)), 0);

/**
 * Voice a progression: each chord as [bass, tenor, alto, soprano], low to high.
 * `topOfLast` puts that note on top of the final chord when it's a chord tone.
 */
export function voiceProgression(chords: readonly ChordId[], topOfLast?: PitchName): Pitch[][] {
  if (chords.length === 0) return [];
  // Choose upper voices from the end backwards, so the required final soprano shapes the rest.
  const uppers: Pitch[][] = new Array<Pitch[]>(chords.length);
  for (let i = chords.length - 1; i >= 0; i--) {
    const chord = chords[i] as ChordId;
    let options = closeVoicings(upperTones(chord));
    const next = uppers[i + 1];
    if (!next && topOfLast) {
      const wanted = options.filter((v) => samePitchName(v[v.length - 1] as Pitch, topOfLast));
      if (wanted.length > 0) options = wanted;
    }
    const score = (v: Pitch[]) =>
      next ? distance(v, next) : Math.abs(pitchToMidi(v[v.length - 1] as Pitch) - 72);
    uppers[i] = options.reduce((best, v) => (score(v) < score(best) ? v : best));
  }
  let previousBass: Pitch | undefined;
  return chords.map((chord, i) => {
    const bass = bassFor(chord, previousBass);
    previousBass = bass;
    return [bass, ...(uppers[i] as Pitch[])];
  });
}
