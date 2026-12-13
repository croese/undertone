import { z } from 'zod';
import { formatPitch, parsePitch } from '../../engine/pitch';
import type { CheckResult } from '../framework/types';
import {
  capitalise,
  isPitchText,
  parseWith,
  positionName,
  spellLike,
  whereOnStaff,
  withOctaveHint,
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
    // Next to G, a black key reads as G♭ (same letter), not F♯; a white key stays natural.
    expect(formatPitch(spellLike(66, [parsePitch('G4')]))).toBe('G♭4');
    expect(formatPitch(spellLike(65, [parsePitch('E4')]))).toBe('F4');
    // No nearby letter: the simplest spelling.
    expect(formatPitch(spellLike(61, like))).toBe('C♯4');
    // Far away, a neighbouring letter means nothing: C4 against A2, not B♯3.
    expect(formatPitch(spellLike(60, [parsePitch('A2')]))).toBe('C4');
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

  it('hints at the octave buttons when a note out of C3–C6 was played in another octave', () => {
    const wrong: CheckResult = {
      correct: false,
      feedback: { message: 'Wrong.', answer: { clef: 'bass', columns: [] }, audio: [] },
    };
    const message = (expected: number[], played: number[]) =>
      withOctaveHint(wrong, expected, played).feedback.message;
    expect(message([40], [52])).toBe(
      "Wrong. If your keyboard doesn't reach down to E2, use its octave-down button (or Z on the computer keyboard).",
    );
    expect(message([86], [74])).toMatch(/reach up to D6, use its octave-up button \(or X/);
    // The first note is fine; the low one came out an octave up.
    expect(message([50, 43], [50, 55])).toMatch(/reach down to G2/);
    // No hint: in range, not an octave, or right.
    expect(message([52], [64])).toBe('Wrong.');
    expect(message([40], [53])).toBe('Wrong.');
    expect(message([40], [])).toBe('Wrong.');
    const right = { ...wrong, correct: true };
    expect(withOctaveHint(right, [40], [52])).toBe(right);
  });
});
