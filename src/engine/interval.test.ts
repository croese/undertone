import {
  directionBetween,
  formatInterval,
  intervalBetween,
  intervalFromSemitones,
  intervalLongName,
  intervalName,
  intervalSemitones,
  invertInterval,
  isPerfectClass,
  letterSteps,
  parseInterval,
  simplifyInterval,
  transpose,
} from './interval';
import { formatPitch, parsePitch } from './pitch';

const p = parsePitch;
const i = parseInterval;
const between = (a: string, b: string) => intervalName(intervalBetween(p(a), p(b)));

describe('intervalBetween', () => {
  it('is spelling-aware: same semitones, different intervals', () => {
    expect(between('C4', 'D♯4')).toBe('A2');
    expect(between('C4', 'E♭4')).toBe('m3');
    expect(between('B♯3', 'C4')).toBe('d2');
  });

  it('names every quality', () => {
    expect(between('C4', 'C4')).toBe('P1');
    expect(between('C4', 'C♯4')).toBe('A1');
    expect(between('F4', 'B4')).toBe('A4');
    expect(between('B3', 'F4')).toBe('d5');
    expect(between('C4', 'A4')).toBe('M6');
    expect(between('E4', 'C5')).toBe('m6');
    expect(between('C♯4', 'B♭4')).toBe('d7');
    expect(between('C♭4', 'G♯4')).toBe('AA5');
    expect(between('C♯4', 'G♭4')).toBe('dd5');
    expect(between('C4', 'C5')).toBe('P8');
    expect(between('C4', 'E5')).toBe('M10');
  });

  it("doesn't care about argument order", () => {
    expect(between('A4', 'C4')).toBe('M6');
    expect(directionBetween(p('A4'), p('C4'))).toBe('down');
    expect(directionBetween(p('C4'), p('A4'))).toBe('up');
    expect(between('C♯4', 'C4')).toBe('A1');
  });

  it('throws beyond doubly augmented', () => {
    expect(() => intervalBetween(p('C𝄫4'), p('G𝄪4'))).toThrow(RangeError);
  });
});

describe('transpose', () => {
  it('writes intervals above and below (book ch. 5.3)', () => {
    expect(formatPitch(transpose(p('C4'), i('M3')))).toBe('E4');
    expect(formatPitch(transpose(p('C4'), i('M3'), 'down'))).toBe('A♭3');
    expect(formatPitch(transpose(p('D♯4'), i('M3')))).toBe('F𝄪4');
    expect(formatPitch(transpose(p('E♭4'), i('A4')))).toBe('A4');
    expect(formatPitch(transpose(p('B3'), i('m2')))).toBe('C4');
    expect(formatPitch(transpose(p('C4'), i('P8'), 'down'))).toBe('C3');
    expect(formatPitch(transpose(p('C4'), i('m10')))).toBe('E♭5');
  });

  it('round-trips with intervalBetween', () => {
    for (const name of [
      'P1',
      'm2',
      'M2',
      'A2',
      'd3',
      'm3',
      'M3',
      'P4',
      'A4',
      'd5',
      'P5',
      'A5',
      'm6',
      'M6',
      'd7',
      'm7',
      'M7',
      'P8',
      'M9',
    ]) {
      for (const start of ['C4', 'F♯3', 'B♭4', 'E4']) {
        expect(between(start, formatPitch(transpose(p(start), i(name))))).toBe(name);
      }
    }
  });
});

describe('interval helpers', () => {
  it('counts semitones', () => {
    expect(intervalSemitones(i('M3'))).toBe(4);
    expect(intervalSemitones(i('A4'))).toBe(6);
    expect(intervalSemitones(i('d5'))).toBe(6);
    expect(intervalSemitones(i('P8'))).toBe(12);
    expect(intervalSemitones(i('m10'))).toBe(15);
  });

  it('names a semitone count with its usual interval', () => {
    const names = Array.from({ length: 13 }, (_, n) => intervalName(intervalFromSemitones(n)));
    expect(names).toEqual([
      'P1',
      'm2',
      'M2',
      'm3',
      'M3',
      'P4',
      'A4',
      'P5',
      'm6',
      'M6',
      'm7',
      'M7',
      'P8',
    ]);
    expect(intervalName(intervalFromSemitones(-4))).toBe('M3');
    expect(intervalName(intervalFromSemitones(16))).toBe('M10');
    expect(intervalName(intervalFromSemitones(24))).toBe('P15');
  });

  it('inverts within the octave (ch. 5.4)', () => {
    expect(intervalName(invertInterval(i('M3')))).toBe('m6');
    expect(intervalName(invertInterval(i('A4')))).toBe('d5');
    expect(intervalName(invertInterval(i('P5')))).toBe('P4');
    expect(intervalName(invertInterval(i('AA2')))).toBe('dd7');
    expect(intervalName(invertInterval(i('M10')))).toBe('m6');
  });

  it('simplifies compound intervals', () => {
    expect(intervalName(simplifyInterval(i('m10')))).toBe('m3');
    expect(intervalName(simplifyInterval(i('P15')))).toBe('P8');
    expect(intervalName(simplifyInterval(i('P8')))).toBe('P8');
    expect(isPerfectClass(12)).toBe(true);
    expect(isPerfectClass(13)).toBe(false);
  });

  it('formats in the book style and in words', () => {
    expect(formatInterval(i('A4'))).toBe('+4');
    expect(formatInterval(i('d5'))).toBe('°5');
    expect(formatInterval(i('AA4'))).toBe('++4');
    expect(formatInterval(i('dd5'))).toBe('°°5');
    expect(intervalLongName(i('m6'))).toBe('minor 6th');
    expect(intervalLongName(i('P1'))).toBe('perfect unison');
    expect(intervalLongName(i('P8'))).toBe('perfect octave');
    expect(intervalLongName(i('M2'))).toBe('major 2nd');
    expect(intervalLongName(i('m3'))).toBe('minor 3rd');
    expect(intervalLongName(i('M9'))).toBe('major 9th');
    expect(intervalLongName(i('P11'))).toBe('perfect 11th');
    expect(intervalLongName(i('m21'))).toBe('minor 21st');
  });

  it('parses aliases and rejects impossible intervals', () => {
    expect(i('+4')).toEqual(i('A4'));
    expect(i('°7')).toEqual(i('d7'));
    expect(() => i('P3')).toThrow();
    expect(() => i('M5')).toThrow();
    expect(() => i('M0')).toThrow();
    expect(() => i('X3')).toThrow();
  });

  it('counts letter steps', () => {
    expect(letterSteps('C', 'E')).toBe(2);
    expect(letterSteps('B', 'C')).toBe(1);
  });
});
