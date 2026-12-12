import {
  checkMiddleC,
  isBlackKey,
  isValidMidiNote,
  midiToSharpName,
  octaveOf,
  pitchClassOf,
} from './midi';

describe('midi naming', () => {
  it('uses scientific pitch notation: middle C = C4 = 60', () => {
    expect(midiToSharpName(60)).toBe('C4');
    expect(midiToSharpName(59)).toBe('B3');
    expect(midiToSharpName(21)).toBe('A0');
    expect(midiToSharpName(108)).toBe('C8');
    expect(midiToSharpName(0)).toBe('C-1');
  });

  it('spells black keys with sharps (no key context yet)', () => {
    expect(midiToSharpName(61)).toBe('C♯4');
    expect(midiToSharpName(70)).toBe('A♯4');
  });

  it('computes pitch class and octave, including negatives', () => {
    expect(pitchClassOf(-1)).toBe(11);
    expect(pitchClassOf(64)).toBe(4);
    expect(octaveOf(48)).toBe(3);
  });

  it('knows which keys are black', () => {
    const black = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71].filter(isBlackKey);
    expect(black).toEqual([61, 63, 66, 68, 70]);
  });

  it('validates MIDI note numbers', () => {
    expect(isValidMidiNote(0)).toBe(true);
    expect(isValidMidiNote(127)).toBe(true);
    expect(isValidMidiNote(128)).toBe(false);
    expect(isValidMidiNote(-1)).toBe(false);
    expect(isValidMidiNote(60.5)).toBe(false);
  });
});

describe('checkMiddleC', () => {
  it('accepts 60', () => {
    expect(checkMiddleC(60)).toEqual({ isMiddleC: true, isC: true, octaveOffset: 0, semitones: 0 });
  });

  it('reports a keyboard shifted down an octave (labelled "C3" by some makers)', () => {
    expect(checkMiddleC(48)).toMatchObject({ isMiddleC: false, isC: true, octaveOffset: -1 });
  });

  it('reports a non-C note', () => {
    expect(checkMiddleC(62)).toMatchObject({ isMiddleC: false, isC: false, semitones: 2 });
  });
});
