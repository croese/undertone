import { z } from 'zod';
import { formatPitch, parsePitch } from '../../engine/pitch';
import {
  capitalise,
  isPitchText,
  parseWith,
  positionName,
  spellLike,
  whereOnStaff,
} from './shared';

describe('generator helpers', () => {
  it('parses params or throws a readable error', () => {
    const schema = z.strictObject({ n: z.number().default(1) });
    expect(parseWith(schema, {})).toEqual({ n: 1 });
    expect(() => parseWith(schema, { n: 'x' })).toThrow(/n/);
  });

  it('capitalises and recognises pitch text', () => {
    expect(capitalise('d major')).toBe('D major');
    expect(isPitchText('F#4')).toBe(true);
    expect(isPitchText('H2')).toBe(false);
  });

  it('spells a played note like the expected ones', () => {
    const like = [parsePitch('G#4')];
    expect(formatPitch(spellLike(68, like))).toBe('G♯4');
    expect(formatPitch(spellLike(67, like))).toBe('G4');
    expect(formatPitch(spellLike(69, like))).toBe('A4');
    // No nearby letter: the simplest spelling.
    expect(formatPitch(spellLike(61, like))).toBe('C♯4');
  });

  it('names staff positions from the bottom, as the book counts them', () => {
    expect(positionName(-4)).toBe('the 1st line (bottom)');
    expect(positionName(4)).toBe('the 5th line (top)');
    expect(positionName(0)).toBe('the 3rd line');
    expect(positionName(-3)).toBe('the 1st space');
    expect(positionName(3)).toBe('the 4th space');
    expect(positionName(5)).toBe('the space above the staff');
    expect(positionName(-5)).toBe('the space below the staff');
    expect(positionName(6)).toBe('the 1st ledger line above');
    expect(positionName(-7)).toBe('the space below the 1st ledger line');
    expect(positionName(-8)).toBe('the 2nd ledger line below');
  });

  it('adds the memory aid for notes on the staff', () => {
    expect(whereOnStaff(parsePitch('A4'), 'treble')).toBe(
      'the 2nd space (treble clef spaces, bottom to top: F A C E)',
    );
    expect(whereOnStaff(parsePitch('D3'), 'bass')).toBe(
      'the 3rd line (bass clef lines, bottom to top: G B D F A)',
    );
    expect(whereOnStaff(parsePitch('C4'), 'treble')).toBe('the 1st ledger line below');
    expect(whereOnStaff(parsePitch('F5'), 'treble')).toBe(
      'the 5th line (treble clef lines, bottom to top: E G B D F)',
    );
  });
});
