import { key } from './key';
import {
  stemDirection,
  type Clef,
  barAccidentals,
  clefRange,
  keySignatureLayout,
  displayedAccidentals,
  ledgerLinesFor,
  pitchAtPosition,
  splitGrandStaff,
  staffPosition,
} from './notation';
import { formatPitch, parsePitch } from './pitch';

const p = parsePitch;

describe('key signature layout', () => {
  const layout = (tonic: string, mode: 'major' | 'minor', clef: Clef) =>
    keySignatureLayout(key(tonic, mode), clef)
      .map((a) => formatPitch(pitchAtPosition(a.position, clef)) + (a.accidental > 0 ? '♯' : '♭'))
      .join(' ');

  it('writes sharps and flats in the standard shapes', () => {
    expect(layout('C♯', 'major', 'treble')).toBe('F5♯ C5♯ G5♯ D5♯ A4♯ E5♯ B4♯');
    expect(layout('C♭', 'major', 'treble')).toBe('B4♭ E5♭ A4♭ D5♭ G4♭ C5♭ F4♭');
    expect(layout('C♯', 'major', 'bass')).toBe('F3♯ C3♯ G3♯ D3♯ A2♯ E3♯ B2♯');
    expect(layout('C♭', 'major', 'bass')).toBe('B2♭ E3♭ A2♭ D3♭ G2♭ C3♭ F2♭');
    expect(layout('C♯', 'major', 'alto')).toBe('F4♯ C4♯ G4♯ D4♯ A3♯ E4♯ B3♯');
    expect(layout('C♭', 'major', 'tenor')).toBe('B3♭ E4♭ A3♭ D4♭ G3♭ C4♭ F3♭');
    // Tenor sharps start low (F3), so G♯ doesn't sit above the staff.
    expect(layout('C♯', 'major', 'tenor')).toBe('F3♯ C4♯ G3♯ D4♯ A3♯ E4♯ B3♯');
  });

  it('takes as many as the key needs, letters in order', () => {
    expect(keySignatureLayout(key('C', 'major'), 'treble')).toEqual([]);
    expect(layout('e', 'minor', 'treble')).toBe('F5♯');
    expect(keySignatureLayout(key('E♭', 'major'), 'bass').map((a) => a.letter)).toEqual([
      'B',
      'E',
      'A',
    ]);
  });
});

describe('accidentals in bars', () => {
  const signs = (notes: string, barStarts: number[], k?: ReturnType<typeof key>) =>
    barAccidentals(
      notes.split(' ').map((n) => [p(n)]),
      new Set(barStarts),
      k,
    ).map(([s]) => s ?? '-');

  it('last to the end of the bar, on their own line or space only', () => {
    expect(signs('F#4 G4 F#4 F#5 F4', [0, 4])).toEqual(['♯', '-', '-', '♯', '-']);
  });

  it('are cancelled with a natural inside the bar', () => {
    expect(signs('F#4 F4 F4 F#4', [0])).toEqual(['♯', '♮', '-', '♯']);
  });

  it('start from the key signature in every bar', () => {
    expect(signs('F#4 F4 F#4', [0, 2], key('G', 'major'))).toEqual(['-', '♮', '-']);
  });
});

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

describe('stem direction', () => {
  const pos = (names: string, clef: Clef = 'treble') =>
    names.split(' ').map((n) => staffPosition(parsePitch(n), clef));
  it('goes down on or above the middle line, up below it', () => {
    expect(stemDirection(pos('B4'))).toBe('down');
    expect(stemDirection(pos('C5'))).toBe('down');
    expect(stemDirection(pos('A4'))).toBe('up');
    expect(stemDirection(pos('D3', 'bass'))).toBe('down');
    expect(stemDirection(pos('C3', 'bass'))).toBe('up');
  });
  it('lets the note farthest from the middle line decide a beamed group', () => {
    // E4 is 4 below the middle line; C5 1 above: up.
    expect(stemDirection(pos('E4 C5'))).toBe('up');
    // G5 is 5 above; A4 1 below: down.
    expect(stemDirection(pos('A4 G5 A4 A4'))).toBe('down');
    // As far above as below: down.
    expect(stemDirection(pos('G4 D5'))).toBe('down');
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

  it('shows a courtesy accidental after the same line or space was altered in the chord before (M6c)', () => {
    const aMinor = key('A', 'minor');
    expect(displayedAccidentals([p('G2')], aMinor, [p('G♯2')])).toEqual(['♮']);
    expect(displayedAccidentals([p('F2')], aMinor, [p('F♯2'), p('A3')])).toEqual(['♮']);
    // Another octave isn't the same line or space; the same accidental again needs nothing new.
    expect(displayedAccidentals([p('G3')], aMinor, [p('G♯2')])).toEqual([null]);
    expect(displayedAccidentals([p('G♯2')], aMinor, [p('G♯2')])).toEqual(['♯']);
    const inBflat = key('B♭', 'major');
    expect(displayedAccidentals([p('B♭3')], inBflat, [p('B3')])).toEqual(['♭']);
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
