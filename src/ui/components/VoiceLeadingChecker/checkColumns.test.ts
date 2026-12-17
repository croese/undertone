import { key } from '../../../engine/key';
import { parsePitch } from '../../../engine/pitch';
import type { Slots } from '../SatbEntry/satbModel';
import { checkColumns, labelColumns } from './checkColumns';

const C = key('C', 'major');
const col = (text: string): Slots =>
  text.split(' ').map((n) => (n === '-' ? null : parsePitch(n))) as unknown as Slots;

describe('checkColumns', () => {
  it('checks only complete columns, and motions between neighbouring ones', () => {
    // I – (half written) – ii: no parallels reported across the gap.
    const columns = [col('C3 G3 E4 C5'), col('D3 - - D5'), col('D3 A3 F4 D5')];
    const { violations, complete } = checkColumns(columns, C);
    expect(complete).toBe(2);
    expect(violations.filter((v) => v.from !== undefined)).toEqual([]);
  });

  it('returns findings with the entry column numbers, and marks the voices', () => {
    const columns = [col('- - - -'), col('C3 G3 E4 C5'), col('D3 A3 F4 D5')];
    const { violations, marks } = checkColumns(columns, C);
    const fifths = violations.find((v) => v.rule === 'parallelFifths');
    expect(fifths).toMatchObject({ chord: 2, from: 1, voices: ['bass', 'tenor'] });
    expect(marks[1]?.[0]).toBe('wrong');
    expect(marks[2]?.[1]).toBe('wrong');
    expect(marks[2]?.[2]).toBeUndefined();
  });

  it('marks warnings as warnings, not as errors (review of M7a)', () => {
    const { violations, marks } = checkColumns([col('E2 C4 G4 C5')], C);
    expect(violations.some((v) => v.rule === 'bassSpacing')).toBe(true);
    expect(violations.filter((v) => v.severity === 'error')).toEqual([]);
    expect(marks[0]?.[0]).toBe('warning');
    expect(marks[0]?.[1]).toBe('warning');
  });

  it('labels complete columns with their numerals', () => {
    expect(labelColumns([col('C3 G3 E4 C5'), col('G2 D4 G4 B4'), col('D3 - - -')], C)).toEqual([
      'I',
      'V',
      '',
    ]);
  });
});
