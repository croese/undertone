import { formatPitchName, parsePitch, parsePitchName } from './pitch';
import {
  degreeName,
  melodicMinorDescending,
  parseDegreeName,
  scale,
  SCALE_TYPES,
  scaleIntervals,
  stepLabels,
  stepPattern,
} from './scale';

const names = (tonic: string, type: Parameters<typeof scale>[1]) =>
  scale(parsePitchName(tonic), type).map(formatPitchName).join(' ');

describe('scales', () => {
  it('spells major and minor scales by letter (ch. 2–3)', () => {
    expect(names('C', 'major')).toBe('C D E F G A B');
    expect(names('F♯', 'major')).toBe('F♯ G♯ A♯ B C♯ D♯ E♯');
    expect(names('G♯', 'harmonicMinor')).toBe('G♯ A♯ B C♯ D♯ E F𝄪');
    expect(names('C', 'naturalMinor')).toBe('C D E♭ F G A♭ B♭');
    expect(names('C', 'melodicMinor')).toBe('C D E♭ F G A B');
    expect(melodicMinorDescending(parsePitchName('C')).map(formatPitchName).join(' ')).toBe(
      'B♭ A♭ G F E♭ D C',
    );
  });

  it('builds modes and other collections', () => {
    expect(names('D', 'dorian')).toBe('D E F G A B C');
    expect(names('F', 'lydian')).toBe('F G A B C D E');
    expect(names('B', 'locrian')).toBe('B C D E F G A');
    expect(names('C', 'blues')).toBe('C E♭ F G♭ G B♭');
    expect(names('A', 'minorPentatonic')).toBe('A C D E G');
    expect(names('C', 'wholeTone')).toBe('C D E F♯ G♯ B♭');
    expect(names('C', 'octatonicHalfWhole')).toBe('C D♭ E♭ E F♯ G A B♭');
  });

  it('keeps the octave of a full pitch and starts bare names in octave 4', () => {
    expect(scale(parsePitch('A3'), 'major')[2]).toEqual(parsePitch('C♯4'));
    expect(scale(parsePitchName('A'), 'major')[0]).toEqual(parsePitch('A4'));
  });

  it('describes step patterns', () => {
    expect(stepPattern(scale(parsePitchName('E♭'), 'major'))).toBe('WWHWWWH');
    expect(stepPattern(scale(parsePitchName('A'), 'harmonicMinor'))).toBe('WHWWHW+HH');
    expect(stepPattern(scale(parsePitchName('C'), 'majorPentatonic'))).toBe('WWm3Wm3');
  });

  it('has interval lists for every type', () => {
    for (const type of SCALE_TYPES)
      expect(scaleIntervals(type)[0]).toEqual({ number: 1, quality: 'P' });
  });
});

describe('scale-degree names (ch. 3.3)', () => {
  it('names degrees, with subtonic for a lowered 7th', () => {
    expect(degreeName(1)).toBe('tonic');
    expect(degreeName(7)).toBe('leading tone');
    expect(degreeName(7, true)).toBe('subtonic');
    expect(() => degreeName(8)).toThrow(RangeError);
  });

  it('parses names', () => {
    expect(parseDegreeName('Leading-tone')).toEqual({ degree: 7, lowered: false });
    expect(parseDegreeName('subtonic')).toEqual({ degree: 7, lowered: true });
    expect(() => parseDegreeName('sub-mediant-ish')).toThrow();
  });
});

describe('stepLabels', () => {
  it('labels each step, back up to the tonic', () => {
    expect(stepLabels(scale(parsePitch('C4'), 'major'))).toEqual([
      'W',
      'W',
      'H',
      'W',
      'W',
      'W',
      'H',
    ]);
    expect(stepLabels(scale(parsePitch('A4'), 'harmonicMinor'))).toEqual([
      'W',
      'H',
      'W',
      'W',
      'H',
      'W+H',
      'H',
    ]);
    expect(stepLabels(scale(parsePitch('C4'), 'majorPentatonic'))).toEqual([
      'W',
      'W',
      'm3',
      'W',
      'm3',
    ]);
  });
});
