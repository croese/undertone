import { key } from './key';
import { formatMelody, parseMelody } from './melody';
import {
  augment,
  changeInterval,
  changeRhythm,
  diminish,
  exactReadings,
  extend,
  invert,
  ornament,
  retrograde,
  sameUpToTransposition,
  transposeSteps,
} from './motive';

const C = key('C', 'major');
const m = (text: string) => parseMelody(text);
const f = formatMelody;

// An original motive: up a 3rd, up a step, down a 4th, in one bar.
const MOTIVE = m('C5/8 E5/8 F5/q C5/q r/q');

describe('motives and their alterations (book ch. 11)', () => {
  it('inverts by scale steps (tonal) or exact intervals (real), around the first note', () => {
    expect(f(invert(MOTIVE, C))).toBe('C5/8 A4/8 G4/q C5/q r/q');
    // Real: a major 3rd down from C is A♭, a minor 2nd below that is G.
    expect(f(invert(MOTIVE, C, true))).toBe('C5/8 A♭4/8 G4/q C5/q r/q');
    // Bach's Invention No. 1 (§11.2.1): C D E F D E C → C B A G B A C.
    expect(f(invert(m('C4/16 D4/16 E4/16 F4/16 D4/16 E4/16 C4/16'), C))).toBe(
      'C4/16 B3/16 A3/16 G3/16 B3/16 A3/16 C4/16',
    );
  });

  it('reverses notes and rhythm, keeping ties between the same notes', () => {
    expect(f(retrograde(MOTIVE))).toBe('r/q C5/q F5/q E5/8 C5/8');
    expect(f(retrograde(m('C5/q D5/q~ D5/8 E5/8')))).toBe('E5/8 D5/8~ D5/q C5/q');
  });

  it('doubles and halves every value', () => {
    expect(f(augment(MOTIVE))).toBe('C5/q E5/q F5/h C5/h r/h');
    expect(f(diminish(MOTIVE))).toBe('C5/16 E5/16 F5/8 C5/8 r/8');
    expect(() => augment(m('C5/w'))).toThrow(/double/);
    expect(() => diminish(m('C5/32'))).toThrow(/halve/);
  });

  it('moves along the scale: a sequence, not an alteration', () => {
    const up = transposeSteps(MOTIVE, C, 1);
    expect(f(up)).toBe('D5/8 F5/8 G5/q D5/q r/q');
    expect(sameUpToTransposition(MOTIVE, up)).toBe(true);
  });

  it('changes one interval, or the rhythm of a pair, or splits a note, or adds notes', () => {
    expect(f(changeInterval(MOTIVE, C, 2, 1))).toBe('C5/8 E5/8 G5/q C5/q r/q');
    expect(f(changeRhythm(MOTIVE, 0) ?? [])).toBe('C5/8. E5/16 F5/q C5/q r/q');
    expect(f(changeRhythm(m('C5/8. E5/16 F5/q'), 0) ?? [])).toBe('C5/8 E5/8 F5/q');
    expect(changeRhythm(MOTIVE, 1)).toBeNull();
    // F down a 4th to C: too far to fill, so no ornament there; E to F is a step: a neighbor.
    expect(ornament(MOTIVE, C, 2)).toBeNull();
    expect(f(ornament(m('C5/q E5/q D5/h'), C, 0) ?? [])).toBe('C5/8 D5/8 E5/q D5/h');
    expect(f(ornament(m('E5/q F5/q'), C, 0) ?? [])).toBe('E5/8 D5/8 F5/q');
    expect(f(extend(m('E5/8 D5/8'), C, 2))).toBe('E5/8 D5/8 C5/8 B4/8');
  });

  it('recognises the exact alterations, wherever they start', () => {
    const variant = transposeSteps(invert(MOTIVE, C), C, 2);
    expect(exactReadings(MOTIVE, variant, C)).toEqual(['inversion']);
    expect(exactReadings(MOTIVE, transposeSteps(MOTIVE, C, -3), C)).toEqual(['transposed']);
    expect(exactReadings(MOTIVE, augment(MOTIVE), C)).toEqual(['augmentation']);
    expect(exactReadings(MOTIVE, changeInterval(MOTIVE, C, 2, 1), C)).toEqual([]);
    // A palindrome is its own retrograde.
    const palindrome = m('C5/q E5/q C5/q');
    expect(exactReadings(palindrome, retrograde(palindrome), C)).toEqual([
      'transposed',
      'retrograde',
    ]);
  });
});
