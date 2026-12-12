import { key } from './key';
import { formatPitch, formatPitchName } from './pitch';
import { spellMidi, spellNotes, spellPitchClass } from './spelling';

const pc = (n: number, tonic: string, mode: 'major' | 'minor') =>
  formatPitchName(spellPitchClass(n, key(tonic, mode)));

describe('spelling played notes (PLAN §5)', () => {
  it('uses diatonic spellings first', () => {
    expect(pc(3, 'B♭', 'major')).toBe('E♭');
    expect(pc(3, 'E', 'major')).toBe('D♯');
    expect(pc(10, 'F♯', 'major')).toBe('A♯');
  });

  it('M1 acceptance: g♯ minor spells D♯, and the raised 7̂ as F𝄪', () => {
    expect(pc(3, 'g♯', 'minor')).toBe('D♯');
    expect(pc(7, 'g♯', 'minor')).toBe('F𝄪');
    expect(pc(5, 'g♯', 'minor')).toBe('E♯');
  });

  it('uses the conventional chromatic spellings', () => {
    expect([1, 3, 6, 8, 10].map((n) => pc(n, 'C', 'major'))).toEqual([
      'D♭',
      'E♭',
      'F♯',
      'A♭',
      'B♭',
    ]);
    expect([8, 10].map((n) => pc(n, 'D', 'major'))).toEqual(['G♯', 'B♭']);
    expect([10, 1, 3].map((n) => pc(n, 'a', 'minor'))).toEqual(['B♭', 'C♯', 'D♯']);
  });

  it('defaults to C major', () => {
    expect(formatPitch(spellMidi(61))).toBe('D♭4');
    expect(formatPitch(spellMidi(66))).toBe('F♯4');
  });

  it('spells groups as chords when they form one', () => {
    // B–D–F–A♭ is vii°7 in c minor.
    expect(spellNotes([59, 62, 65, 68], key('c', 'minor')).map(formatPitch)).toEqual([
      'B3',
      'D4',
      'F4',
      'A♭4',
    ]);
    // D major triad in C major: the chord's 3rd is F♯ (stacked thirds), not G♭.
    expect(spellNotes([62, 66, 69]).map(formatPitch)).toEqual(['D4', 'F♯4', 'A4']);
    // Two notes: no chord, spelled one by one.
    expect(spellNotes([61, 63], key('E', 'major')).map(formatPitch)).toEqual(['C♯4', 'D♯4']);
  });
});
