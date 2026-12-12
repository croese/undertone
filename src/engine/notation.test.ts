import { key } from './key';
import {
  clefRange,
  displayedAccidentals,
  ledgerLinesFor,
  pitchAtPosition,
  splitGrandStaff,
  staffPosition,
} from './notation';
import { formatPitch, parsePitch } from './pitch';

const p = parsePitch;

describe('staff positions', () => {
  it('counts positions from the middle line, + upward (lines even, spaces odd)', () => {
    expect(staffPosition(p('B4'), 'treble')).toBe(0);
    expect(staffPosition(p('F5'), 'treble')).toBe(4);
    expect(staffPosition(p('E4'), 'treble')).toBe(-4);
    expect(staffPosition(p('C4'), 'treble')).toBe(-6);
    expect(staffPosition(p('D3'), 'bass')).toBe(0);
    expect(staffPosition(p('C4'), 'alto')).toBe(0);
    expect(staffPosition(p('A3'), 'tenor')).toBe(0);
    // Accidentals don't move a note.
    expect(staffPosition(p('B♭4'), 'treble')).toBe(0);
  });

  it('maps positions back to pitches, using the key signature', () => {
    expect(formatPitch(pitchAtPosition(0, 'treble'))).toBe('B4');
    expect(formatPitch(pitchAtPosition(0, 'treble', key('F', 'major')))).toBe('B♭4');
    expect(formatPitch(pitchAtPosition(-6, 'treble', key('D', 'major')))).toBe('C♯4');
    expect(formatPitch(pitchAtPosition(1, 'bass'))).toBe('E3');
  });

  it('counts ledger lines', () => {
    expect(ledgerLinesFor(p('C4'), 'treble')).toBe(1);
    expect(ledgerLinesFor(p('B3'), 'treble')).toBe(1);
    expect(ledgerLinesFor(p('A3'), 'treble')).toBe(2);
    expect(ledgerLinesFor(p('A5'), 'treble')).toBe(1);
    expect(ledgerLinesFor(p('G5'), 'treble')).toBe(0);
    expect(ledgerLinesFor(p('C4'), 'bass')).toBe(1);
  });

  it('gives each clef a comfortable range (two ledger lines either side)', () => {
    expect(clefRange('treble').map(formatPitch)).toEqual(['A3', 'C6']);
    expect(clefRange('bass').map(formatPitch)).toEqual(['C2', 'E4']);
  });
});

describe('displayed accidentals', () => {
  it('shows only what the key signature does not already say', () => {
    const inBflat = key('B♭', 'major');
    expect(displayedAccidentals([p('B♭4'), p('E♭5'), p('F5')], inBflat)).toEqual([
      null,
      null,
      null,
    ]);
    expect(displayedAccidentals([p('B4')], inBflat)).toEqual(['♮']);
    expect(displayedAccidentals([p('F♯4')], inBflat)).toEqual(['♯']);
    expect(displayedAccidentals([p('C♯4'), p('F𝄪4')], key('g♯', 'minor'))).toEqual([null, '𝄪']);
  });

  it('shows every accidental with no key', () => {
    expect(displayedAccidentals([p('E♭4'), p('G4'), p('C𝄫5')])).toEqual(['♭', null, '𝄫']);
  });
});

describe('grand staff', () => {
  it('puts middle C and above in the treble, below in the bass', () => {
    const { treble, bass } = splitGrandStaff([p('C3'), p('E4'), p('C4'), p('B3'), p('B♯3')]);
    expect(treble.map(formatPitch)).toEqual(['C4', 'E4']);
    // B♯3 sounds as C4 but is written below middle C, so it goes in the bass.
    expect(bass.map(formatPitch)).toEqual(['C3', 'B3', 'B♯3']);
  });
});
