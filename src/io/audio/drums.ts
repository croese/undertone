/**
 * The drum kit (M8c, DECISIONS "M8c decisions"): kick, side stick, snare, closed hi-hat and clave, built from
 * Tone.js synths (no samples). Hits are General MIDI drum notes (`engine/texture.ts`'s `DRUM_NOTES`), so the same
 * notes go to MIDI out on channel 10.
 */
import { DRUM_NOTES } from '../../engine/texture';

type ToneModule = typeof import('tone');

interface Hit {
  triggerAttackRelease(...args: unknown[]): unknown;
}

export interface DrumKit {
  /** Strike a drum note at an audio-clock time; velocity 0–127. Unknown notes are ignored. */
  hit(note: number, time: number, velocity: number): void;
}

export function createDrumKit(Tone: ToneModule): DrumKit {
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 },
    volume: -4,
  }).toDestination();
  const snare = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
    volume: -10,
  }).toDestination();
  const stick = new Tone.NoiseSynth({
    noise: { type: 'pink' },
    envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 },
    volume: -8,
  }).toDestination();
  const hat = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.05, release: 0.01 },
    harmonicity: 5.1,
    modulationIndex: 32,
    resonance: 4000,
    octaves: 1.5,
    volume: -26,
  }).toDestination();
  const clave = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.02 },
    volume: -6,
  }).toDestination();
  const voices: Record<number, (time: number, v: number) => void> = {
    [DRUM_NOTES.kick]: (time, v) => (kick as Hit).triggerAttackRelease('C1', 0.3, time, v),
    [DRUM_NOTES.snare]: (time, v) => (snare as Hit).triggerAttackRelease(0.15, time, v),
    [DRUM_NOTES.stick]: (time, v) => (stick as Hit).triggerAttackRelease(0.03, time, v),
    [DRUM_NOTES.hat]: (time, v) => (hat as Hit).triggerAttackRelease(300, 0.04, time, v),
    [DRUM_NOTES.clave]: (time, v) => (clave as Hit).triggerAttackRelease(2500, 0.05, time, v),
  };
  return {
    hit(note, time, velocity) {
      voices[note]?.(time, velocity / 127);
    },
  };
}
