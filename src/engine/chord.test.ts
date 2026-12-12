import {
  chordSymbol,
  chordTones,
  identifyChord,
  isSeventhChord,
  makeChord,
  parseChordSymbol,
  voiceChord,
} from './chord';
import { key } from './key';
import { formatPitch, formatPitchName, parsePitch, parsePitchName } from './pitch';

const midi = (...names: string[]) =>
  names.map((n) => {
    const p = parsePitch(n);
    return (
      (p.octave + 1) * 12 + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[p.letter] + p.accidental
    );
  });
const best = (notes: number[], k?: Parameters<typeof identifyChord>[1]) =>
  identifyChord(notes, k)[0];

describe('chord tones and symbols', () => {
  it('stacks spelled thirds', () => {
    expect(chordTones(parsePitchName('D♯'), 'maj').map(formatPitchName)).toEqual([
      'D♯',
      'F𝄪',
      'A♯',
    ]);
    expect(chordTones(parsePitchName('B'), 'hdim7').map(formatPitchName)).toEqual([
      'B',
      'D',
      'F',
      'A',
    ]);
    expect(chordTones(parsePitchName('C♯'), 'dim7').map(formatPitchName)).toEqual([
      'C♯',
      'E',
      'G',
      'B♭',
    ]);
  });

  it('writes lead-sheet symbols (book ch. 6.2, 8)', () => {
    expect(chordSymbol(parsePitchName('E♭'), 'maj', parsePitchName('G'))).toBe('E♭/G');
    expect(chordSymbol(parsePitchName('C'), 'maj', parsePitchName('C'))).toBe('C');
    expect(makeChord(parsePitchName('G'), 'dom7', 3).symbol).toBe('G7/F');
    expect(makeChord(parsePitchName('G'), 'dom7', 3).figuredBass).toBe('4/2');
    expect(() => makeChord(parsePitchName('G'), 'maj', 3)).toThrow(RangeError);
  });

  it('parses symbol aliases', () => {
    expect(parseChordSymbol('GΔ7').symbol).toBe('Gmaj7');
    expect(parseChordSymbol('CM7').symbol).toBe('Cmaj7');
    expect(parseChordSymbol('Bm7b5').symbol).toBe('Bø7');
    expect(parseChordSymbol('Ebmin').symbol).toBe('E♭m');
    expect(parseChordSymbol('Bbo7/Db').symbol).toBe('B♭°7/D♭');
    expect(parseChordSymbol('G7sus').quality).toBe('dom7sus4');
    expect(() => parseChordSymbol('Cxyz')).toThrow();
    expect(() => parseChordSymbol('C/D')).toThrow();
    expect(() => parseChordSymbol('H')).toThrow();
  });

  it('voices chords in close position from the bass', () => {
    expect(voiceChord(parseChordSymbol('G/D'), 3).map(formatPitch)).toEqual(['D3', 'G3', 'B3']);
    expect(voiceChord(parseChordSymbol('B7/A')).map(formatPitch)).toEqual([
      'A4',
      'B4',
      'D♯5',
      'F♯5',
    ]);
    expect(isSeventhChord('dom7')).toBe(true);
  });
});

describe('identifyChord', () => {
  it('needs three pitch classes', () => {
    expect(identifyChord([])).toEqual([]);
    expect(identifyChord(midi('C4', 'E4', 'C5'))).toEqual([]);
  });

  it('names triads and inversions from MIDI', () => {
    expect(best(midi('C4', 'E4', 'G4'))?.symbol).toBe('C');
    expect(best(midi('E3', 'C4', 'G4'))?.symbol).toBe('C/E');
    expect(best(midi('E3', 'C4', 'G4'))?.inversion).toBe(1);
    expect(best(midi('G2', 'C4', 'E4', 'C5'))?.figuredBass).toBe('6/4');
  });

  it('M1 acceptance: E♭–G–B♭ in B♭ major is E♭', () => {
    expect(best(midi('E♭4', 'G4', 'B♭4'), key('B♭', 'major'))?.symbol).toBe('E♭');
  });

  it('spells from the key: the same keys in different keys', () => {
    // MIDI 63-67-70 is E♭ major in B♭, but D♯–F𝄪–A♯ (V) in g♯ minor.
    expect(best(midi('E♭4', 'G4', 'B♭4'), key('g♯', 'minor'))?.symbol).toBe('D♯');
    expect(best(midi('E♭4', 'G4', 'B♭4'), key('g♯', 'minor'))?.pitches.map(formatPitch)).toEqual([
      'D♯4',
      'F𝄪4',
      'A♯4',
    ]);
  });

  it('keeps the spelling of written notes and ranks matching readings first', () => {
    const written = ['A♭4', 'C5', 'E5'].map(parsePitch);
    expect(best(written as never)?.symbol).toBe('A♭+');
    const misspelled = ['C4', 'E4', 'A♭4'].map(parsePitch);
    // C–E–A♭ isn't a spelling of any chord: readings come back respelled.
    expect(identifyChord(misspelled).length).toBeGreaterThan(0);
  });

  it('uses the key to pick among symmetric chords', () => {
    expect(best(midi('C4', 'E4', 'G♯4'), key('a', 'minor'))?.symbol).toBe('C+');
    expect(best(midi('E4', 'G4', 'B♭4', 'D♭5'), key('f', 'minor'))?.symbol).toBe('E°7');
    expect(best(midi('B3', 'D4', 'F4', 'A♭4'), key('c', 'minor'))?.symbol).toBe('B°7');
  });

  it('prefers the bass as root when readings tie (sus2 vs sus4)', () => {
    expect(best(midi('C4', 'D4', 'G4'))?.symbol).toBe('Csus2');
    expect(best(midi('G3', 'C4', 'D4'))?.symbol).toBe('Gsus4');
    const readings = identifyChord(midi('C4', 'D4', 'G4')).map((c) => c.symbol);
    expect(readings).toContain('Gsus4/C');
  });

  it('names seventh chords with a missing 5th', () => {
    const c = best(midi('G3', 'B3', 'F4'));
    expect(c?.symbol).toBe('G7');
    expect(c?.missing).toEqual(['5th']);
  });

  it('lists a dim7 under all four roots', () => {
    expect(identifyChord(midi('B3', 'D4', 'F4', 'A♭4'))).toHaveLength(4);
  });
});
