/**
 * Decode raw Web MIDI bytes into the few messages Undertone cares about.
 *
 * A MIDI channel message is 1 status byte + 1–2 data bytes. The status byte's high nibble is the
 * message type, the low nibble the channel (0–15). We accept every channel: a learner's keyboard may
 * be set to any of them. Running status doesn't occur here: Web MIDI always delivers complete messages.
 */

export type MidiMessage =
  | { kind: 'noteOn'; note: number; velocity: number; channel: number }
  | { kind: 'noteOff'; note: number; channel: number }
  | { kind: 'sustain'; down: boolean; channel: number }
  | { kind: 'allNotesOff'; channel: number }
  | { kind: 'other' };

const NOTE_OFF = 0x80;
const NOTE_ON = 0x90;
const CONTROL_CHANGE = 0xb0;
const CC_SUSTAIN = 64;
const CC_ALL_SOUND_OFF = 120;
const CC_ALL_NOTES_OFF = 123;

export function parseMidiMessage(data: ArrayLike<number> | null | undefined): MidiMessage {
  if (!data || data.length < 3) return { kind: 'other' };
  const status = data[0] ?? 0;
  const type = status & 0xf0;
  const channel = status & 0x0f;
  const d1 = data[1] ?? 0;
  const d2 = data[2] ?? 0;

  switch (type) {
    case NOTE_ON:
      // By the MIDI spec, note-on with velocity 0 means note-off (many keyboards send it that way).
      return d2 === 0
        ? { kind: 'noteOff', note: d1, channel }
        : { kind: 'noteOn', note: d1, velocity: d2, channel };
    case NOTE_OFF:
      return { kind: 'noteOff', note: d1, channel };
    case CONTROL_CHANGE:
      if (d1 === CC_SUSTAIN) return { kind: 'sustain', down: d2 >= 64, channel };
      if (d1 === CC_ALL_NOTES_OFF || d1 === CC_ALL_SOUND_OFF)
        return { kind: 'allNotesOff', channel };
      return { kind: 'other' };
    default:
      return { kind: 'other' };
  }
}
