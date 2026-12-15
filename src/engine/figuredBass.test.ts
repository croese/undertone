import { key } from './key';
import { figuresFor, intervalsAboveBass, parseFigures, realizeFigures } from './figuredBass';
import { parseRoman } from './roman';
import { formatPitchName, parsePitchName } from './pitch';

const realize = (bass: string, figures: string, tonic = 'C', mode: 'major' | 'minor' = 'major') =>
  realizeFigures(parsePitchName(bass), figures, key(tonic, mode))?.map(formatPitchName) ?? null;

describe('figured bass (book ch. 16)', () => {
  it('expands the abbreviations', () => {
    expect(parseFigures('')?.map((f) => f.number)).toEqual([3, 5]);
    expect(parseFigures('6')?.map((f) => f.number)).toEqual([3, 6]);
    expect(parseFigures('65')?.map((f) => f.number)).toEqual([3, 5, 6]);
    expect(parseFigures('4/2')?.map((f) => f.number)).toEqual([2, 4, 6]);
    expect(parseFigures('2')?.map((f) => f.number)).toEqual([2, 4, 6]);
    expect(parseFigures('9')).toBeNull();
  });

  it('spells notes from the key signature', () => {
    expect(realize('D', '6', 'B♭')).toEqual(['D', 'F', 'B♭']);
    expect(realize('A', '6/5', 'B♭')).toEqual(['A', 'C', 'E♭', 'F']);
  });

  it('applies accidentals to the figure they stand next to, or to the third when alone', () => {
    expect(realize('E', '♯', 'A', 'minor')).toEqual(['E', 'G♯', 'B']);
    expect(realize('E', '7', 'A', 'minor')).toEqual(['E', 'G', 'B', 'D']);
    expect(realize('E', '♯7', 'A', 'minor')).toEqual(['E', 'G', 'B', 'D♯']);
    expect(realize('B', '♯6/4/3', 'A', 'minor')).toEqual(['B', 'D', 'E', 'G♯']);
    expect(realize('B', '6/♯4/3', 'A', 'minor')).toEqual(['B', 'D', 'E♯', 'G']);
    expect(realize('B', '6/5/♮3', 'F')).toEqual(['B', 'D', 'F', 'G']);
    expect(realize('D', '♭6', 'C')).toEqual(['D', 'F', 'B♭']);
  });
});

describe('figuresFor', () => {
  const a = key('A', 'minor');
  const fig = (text: string, k = a) => {
    const chord = parseRoman(text, k);
    if (!chord) throw new Error(text);
    return figuresFor(chord, k);
  };

  it('gives the inversion figures for diatonic chords in major', () => {
    const C = key('C', 'major');
    expect(['I', 'ii6', 'I6/4', 'V7', 'V6/5', 'V4/3', 'V4/2'].map((t) => fig(t, C))).toEqual([
      '',
      '6',
      '6/4',
      '7',
      '6/5',
      '4/3',
      '4/2',
    ]);
  });

  it('shows the raised leading tone in minor', () => {
    expect(fig('V')).toBe('♯');
    expect(fig('V6')).toBe('6');
    expect(fig('V7')).toBe('7/♯');
    expect(fig('V6/5')).toBe('6/5');
    expect(fig('V4/3')).toBe('♯6/4/3');
    expect(fig('V4/2')).toBe('♯4/2');
    expect(fig('vii°7')).toBe('7');
  });

  it('shows the accidentals of secondary chords', () => {
    const C = key('C', 'major');
    expect(fig('V/V', C)).toBe('♯');
    expect(fig('V6/V', C)).toBe('6');
    expect(fig('V7/IV', C)).toBe('♭7');
    expect(fig('vii°7/V', C)).toBe('♭7');
    expect(fig('V7/V', key('f♯', 'minor'))).toBe('7/♯5/♯');
  });

  it('round-trips through realizeFigures for every diatonic and secondary chord', () => {
    for (const k of [key('E♭', 'major'), key('f♯', 'minor'), key('B', 'major')]) {
      for (const text of [
        'I',
        'ii6',
        'V',
        'V7',
        'V6/5',
        'V4/3',
        'V4/2',
        'vii°7',
        'V7/V',
        'V6/5/IV',
      ]) {
        const chord = parseRoman(text, k);
        if (!chord) continue;
        const notes = realizeFigures(chord.bass, figuresFor(chord, k), k);
        expect(notes?.map(formatPitchName).sort(), `${text} in ${k.tonic.letter}`).toEqual(
          chord.tones.map(formatPitchName).sort(),
        );
      }
    }
  });
});

describe('intervalsAboveBass', () => {
  it('gives the full figures of each inversion, low to high', () => {
    expect(intervalsAboveBass(false, 1)).toEqual([3, 6]);
    expect(intervalsAboveBass(true, 2)).toEqual([3, 4, 6]);
    expect(intervalsAboveBass(true, 3)).toEqual([2, 4, 6]);
  });
});
