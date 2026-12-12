import {
  accidentalSymbol,
  fifthsOf,
  formatPitch,
  isEnharmonic,
  midiToPitchCandidates,
  parsePitch,
  parsePitchName,
  pitchAtStep,
  pitchClass,
  pitchNameFromFifths,
  pitchToMidi,
  samePitch,
  spellMidiWithLetter,
  staffStep,
} from './pitch';

const p = parsePitch;

describe('pitch ↔ MIDI', () => {
  it('uses scientific pitch notation with the octave tied to the letter', () => {
    expect(pitchToMidi(p('C4'))).toBe(60);
    expect(pitchToMidi(p('A4'))).toBe(69);
    expect(pitchToMidi(p('B♯3'))).toBe(60);
    expect(pitchToMidi(p('C♭4'))).toBe(59);
    expect(pitchToMidi(p('C-1'))).toBe(0);
  });

  it('computes pitch classes for any spelling', () => {
    expect(pitchClass(parsePitchName('C♭'))).toBe(11);
    expect(pitchClass(parsePitchName('B♯'))).toBe(0);
    expect(pitchClass(parsePitchName('F𝄪'))).toBe(7);
  });

  it('lists every spelling up to double accidentals, simplest first', () => {
    expect(midiToPitchCandidates(63).map(formatPitch)).toEqual(['D♯4', 'E♭4', 'F𝄫4']);
    expect(midiToPitchCandidates(60).map(formatPitch)).toEqual(['C4', 'B♯3', 'D𝄫4']);
    // G♯/A♭ has only two spellings.
    expect(midiToPitchCandidates(68).map(formatPitch)).toEqual(['G♯4', 'A♭4']);
  });

  it('spells a MIDI note with a given letter or reports it impossible', () => {
    expect(spellMidiWithLetter(61, 'D')).toEqual(p('D♭4'));
    expect(spellMidiWithLetter(59, 'C')).toEqual(p('C♭4'));
    expect(spellMidiWithLetter(60, 'E')).toBeNull();
  });

  it('measures staff position in letter steps', () => {
    expect(staffStep(p('C4'))).toBe(28);
    expect(staffStep(p('B♯3'))).toBe(27);
    expect(pitchAtStep(30)).toEqual(p('E4'));
    expect(pitchAtStep(27, 1)).toEqual(p('B♯3'));
  });

  it('compares pitches', () => {
    expect(isEnharmonic(p('D♯4'), p('E♭4'))).toBe(true);
    expect(samePitch(p('D♯4'), p('E♭4'))).toBe(false);
    expect(samePitch(p('D♯4'), p('D♯4'))).toBe(true);
  });
});

describe('parsing and formatting', () => {
  it('accepts Unicode and ASCII accidentals', () => {
    expect(parsePitch('Eb4')).toEqual(p('E♭4'));
    expect(parsePitch('F#3')).toEqual(p('F♯3'));
    expect(parsePitch('Fx3')).toEqual(p('F𝄪3'));
    expect(parsePitch('F##3')).toEqual(p('F𝄪3'));
    expect(parsePitch('Bbb2')).toEqual(p('B𝄫2'));
    expect(parsePitch('E♮5')).toEqual(p('E5'));
    expect(parsePitchName('e♭')).toEqual({ letter: 'E', accidental: -1 });
  });

  it('rejects junk', () => {
    expect(() => parsePitch('H4')).toThrow();
    expect(() => parsePitch('C')).toThrow();
    expect(() => parsePitchName('C4')).toThrow();
    expect(() => parsePitchName('')).toThrow();
  });

  it('writes double accidentals with 𝄪 and 𝄫 like the book', () => {
    expect(accidentalSymbol(2)).toBe('𝄪');
    expect(accidentalSymbol(-2)).toBe('𝄫');
    expect(accidentalSymbol(3)).toBe('♯♯♯');
    expect(accidentalSymbol(-3)).toBe('♭♭♭');
  });
});

describe('line of fifths', () => {
  it('places notes on the line of fifths', () => {
    expect(fifthsOf(parsePitchName('C'))).toBe(0);
    expect(fifthsOf(parsePitchName('F♯'))).toBe(6);
    expect(fifthsOf(parsePitchName('B♭'))).toBe(-2);
    expect(fifthsOf(parsePitchName('C♭'))).toBe(-7);
  });

  it('round-trips', () => {
    for (let f = -15; f <= 15; f++) expect(fifthsOf(pitchNameFromFifths(f))).toBe(f);
  });
});
