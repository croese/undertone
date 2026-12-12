import { identifyChord, makeChord, parseChordSymbol } from './chord';
import { key } from './key';
import { parsePitchName } from './pitch';
import { romanNumeral, withRomanNumerals } from './roman';

const rn = (symbol: string, tonic: string, mode: 'major' | 'minor') =>
  romanNumeral(parseChordSymbol(symbol), key(tonic, mode))?.text ?? null;

describe('romanNumeral (diatonic, book ch. 7–8)', () => {
  it('labels every triad in major', () => {
    expect(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°'].map((s) => rn(s, 'C', 'major'))).toEqual([
      'I',
      'ii',
      'iii',
      'IV',
      'V',
      'vi',
      'vii°',
    ]);
  });

  it('labels minor-key chords from natural and raised 6̂/7̂', () => {
    expect(
      ['Am', 'B°', 'C', 'Dm', 'Em', 'E', 'F', 'G', 'G♯°', 'C+'].map((s) => rn(s, 'a', 'minor')),
    ).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII', 'vii°', 'III+']);
    expect(rn('F♯°', 'a', 'minor')).toBe('♯vi°');
    expect(rn('Am(maj7)', 'a', 'minor')).toBe('iM7');
  });

  it('labels sevenths and their inversions with figured bass', () => {
    expect(rn('Cmaj7', 'C', 'major')).toBe('IM7');
    expect(rn('G7/B', 'C', 'major')).toBe('V6/5');
    expect(rn('G7/D', 'C', 'major')).toBe('V4/3');
    expect(rn('G7/F', 'C', 'major')).toBe('V4/2');
    expect(rn('Bø7/D', 'C', 'major')).toBe('viiø6/5');
    expect(rn('G♯°7', 'a', 'minor')).toBe('vii°7');
    expect(rn('Fmaj7/A', 'C', 'major')).toBe('IVM6/5');
    expect(rn('E7', 'a', 'minor')).toBe('V7');
    expect(rn('C+maj7', 'a', 'minor')).toBe('III+M7');
  });

  it('M1 acceptance: E♭–G–B♭ in B♭ major is IV', () => {
    const [chord] = withRomanNumerals(
      identifyChord([63, 67, 70], key('B♭', 'major')),
      key('B♭', 'major'),
    );
    expect(`${chord?.symbol ?? ''} — ${chord?.roman ?? ''}`).toBe('E♭ — IV');
  });

  it('returns null for chromatic and sus chords', () => {
    expect(rn('D', 'C', 'major')).toBeNull();
    expect(rn('Csus4', 'C', 'major')).toBeNull();
    expect(rn('C6', 'C', 'major')).toBeNull();
    expect(romanNumeral(makeChord(parsePitchName('E♭'), 'maj'), key('C', 'major'))).toBeNull();
    const [chord] = withRomanNumerals([makeChord(parsePitchName('D'), 'maj')], key('C', 'major'));
    expect(chord?.roman).toBeUndefined();
  });

  it('splits figures for stacked display', () => {
    expect(romanNumeral(parseChordSymbol('G7/B'), key('C', 'major'))).toMatchObject({
      numeral: 'V',
      qualityMark: '',
      figures: ['6', '5'],
      degree: 5,
    });
  });
});
