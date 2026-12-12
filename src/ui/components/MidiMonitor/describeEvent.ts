/** One-line text for a note event, as shown in the input monitor. */
import { midiToSharpName } from '../../../engine/midi';
import type { NoteEvent } from '../../../io/midi/types';

export function describeEvent(e: NoteEvent): string {
  switch (e.type) {
    case 'noteOn':
      return `Note on  ${midiToSharpName(e.midi)} (${e.midi}) vel ${e.velocity}`;
    case 'noteOff':
      return `Note off ${midiToSharpName(e.midi)} (${e.midi})`;
    case 'sustain':
      return `Sustain ${e.down ? 'down' : 'up'}`;
    case 'chord':
      return `Chord    ${e.midis.map(midiToSharpName).join(' ')}`;
    case 'sequence':
      return `Sequence ${e.notes.map((n) => midiToSharpName(n.midi)).join(' ')}`;
  }
}
