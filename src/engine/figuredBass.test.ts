import { key } from './key';
import { parseFigures, realizeFigures } from './figuredBass';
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
