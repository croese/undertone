import { parseMidiMessage } from './midiMessage';

describe('parseMidiMessage', () => {
  it('decodes note on, on any channel', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({
      kind: 'noteOn',
      note: 60,
      velocity: 100,
      channel: 0,
    });
    expect(parseMidiMessage([0x9f, 61, 1])).toMatchObject({ kind: 'noteOn', channel: 15 });
  });

  it('treats note on with velocity 0 as note off', () => {
    expect(parseMidiMessage([0x90, 60, 0])).toEqual({ kind: 'noteOff', note: 60, channel: 0 });
  });

  it('decodes note off', () => {
    expect(parseMidiMessage([0x83, 64, 40])).toEqual({ kind: 'noteOff', note: 64, channel: 3 });
  });

  it('decodes the sustain pedal (CC64, >= 64 is down)', () => {
    expect(parseMidiMessage([0xb0, 64, 127])).toMatchObject({ kind: 'sustain', down: true });
    expect(parseMidiMessage([0xb0, 64, 64])).toMatchObject({ kind: 'sustain', down: true });
    expect(parseMidiMessage([0xb0, 64, 63])).toMatchObject({ kind: 'sustain', down: false });
  });

  it('decodes all-notes-off and all-sound-off', () => {
    expect(parseMidiMessage([0xb0, 123, 0])).toMatchObject({ kind: 'allNotesOff' });
    expect(parseMidiMessage([0xb0, 120, 0])).toMatchObject({ kind: 'allNotesOff' });
  });

  it('ignores everything else', () => {
    expect(parseMidiMessage([0xb0, 1, 50])).toEqual({ kind: 'other' }); // mod wheel
    expect(parseMidiMessage([0xe0, 0, 64])).toEqual({ kind: 'other' }); // pitch bend
    expect(parseMidiMessage([0xf8])).toEqual({ kind: 'other' }); // clock
    expect(parseMidiMessage(null)).toEqual({ kind: 'other' });
  });
});
