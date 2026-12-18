/**
 * What a drill's MIDI export contains (PLAN §9 M3 "MIDI export"): the sound as it's played (cadence,
 * rest, question, with the same step lengths), or, for a silent prompt, its notation one column a second.
 */
import { pitchToMidi } from '../../../engine/pitch';
import type { Notation, PlaySteps, TimedSound } from '../../../exercises/framework/types';
import { stepsToNotes, type MidiFileNote } from '../../../io/midi/midiFile';
import { promptSound } from './useDrillSession';

export function soundNotes(audio: PlaySteps, context?: PlaySteps): MidiFileNote[] {
  const { steps, lengths } = promptSound(audio, context);
  return stepsToNotes(steps, lengths);
}

export function notationNotes(notation: Notation): MidiFileNote[] {
  return stepsToNotes(
    notation.columns.map((c) => c.notes.map((n) => pitchToMidi(n.pitch))),
    1,
  );
}

/** Timed notes as MIDI file notes: drums on channel 10 (General MIDI), the synth lead on channel 2 (M8c). */
export function timedNotes(timed: TimedSound): MidiFileNote[] {
  return timed.notes.flatMap((n) =>
    n.midis.map((midi) => ({
      midi,
      start: n.start,
      duration: n.length,
      ...(n.velocity === undefined ? {} : { velocity: n.velocity }),
      ...(n.voice === 'drums' ? { channel: 10 } : n.voice === 'lead' ? { channel: 2 } : {}),
    })),
  );
}

/** The notes to export for a prompt or feedback, or null when there's nothing to play. */
export function exportNotes(
  audio: PlaySteps | undefined,
  context: PlaySteps | undefined,
  notation: Notation | undefined,
  timed?: TimedSound,
): MidiFileNote[] | null {
  if (timed && timed.notes.length > 0) return timedNotes(timed);
  const hasSound = (audio?.length ?? 0) > 0 || (context?.length ?? 0) > 0;
  if (hasSound) return soundNotes(audio ?? [], context);
  if (notation && notation.columns.some((c) => c.notes.length > 0)) return notationNotes(notation);
  return null;
}
