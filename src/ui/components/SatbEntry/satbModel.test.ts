import { key } from '../../../engine/key';
import { formatPitch, parsePitch, type Pitch, pitchToMidi } from '../../../engine/pitch';
import {
  assignByRegister,
  completeVoices,
  initialSatb,
  type SatbAction,
  satbReducer,
  type SatbState,
  satbValue,
  type Slots,
} from './satbModel';

const ctx = { key: key('C', 'major'), maxColumns: 8 };
const run = (actions: SatbAction[], state: SatbState = initialSatb()) =>
  actions.reduce((s, a) => satbReducer(s, a, ctx), state);
const show = (s: Slots) => s.map((p) => (p ? formatPitch(p) : '-')).join(' ');
const ps = (text: string) => text.split(' ').map(parsePitch);
const midi = (text: string) => ps(text).map(pitchToMidi);

describe('assigning voices by register', () => {
  it('gives four notes to bass, tenor, alto and soprano from the lowest', () => {
    expect(show(assignByRegister(ps('E4 C3 C5 G3')))).toBe('C3 G3 E4 C5');
  });

  it('puts fewer notes on the voices of their staff', () => {
    expect(show(assignByRegister(ps('C3 C5')))).toBe('C3 - - C5');
    expect(show(assignByRegister(ps('C3 G3')))).toBe('C3 G3 - -');
    expect(show(assignByRegister(ps('E4 C5')))).toBe('- - E4 C5');
    expect(show(assignByRegister(ps('C3 E4 C5')))).toBe('C3 - E4 C5');
  });

  it('keeps the voices in order when one staff has three notes', () => {
    expect(show(assignByRegister(ps('C3 E3 G3')))).toBe('C3 E3 G3 -');
  });
});

describe('entering four parts', () => {
  it('a chord played together is a column; the next one starts another', () => {
    const s = run([
      { type: 'addMidi', midis: midi('C3 G3 E4 C5') },
      { type: 'addMidi', midis: midi('F3 A3 F4 C5') },
    ]);
    expect(satbValue(s).map(show)).toEqual(['C3 G3 E4 C5', 'F3 A3 F4 C5']);
    expect(completeVoices(satbValue(s))).toHaveLength(2);
  });

  it('keys played one at a time fill a column, then move on', () => {
    const s = run(
      ['C3', 'C5', 'G3', 'E4', 'G2'].map((n) => ({ type: 'addMidi', midis: midi(n) }) as const),
    );
    expect(satbValue(s).map(show)).toEqual(['C3 G3 E4 C5', 'G2 - - -']);
    expect(completeVoices(satbValue(s))).toBeNull();
  });

  it('clicks add notes to the staff they are on, and a second click removes one', () => {
    let s = run([
      { type: 'toggleAt', column: 0, position: -6, clef: 'treble' }, // C4… on the treble: soprano
      { type: 'toggleAt', column: 0, position: -6, clef: 'bass' }, // E2 on the bass: bass
    ]);
    expect(show(satbValue(s)[0] as Slots)).toBe('E2 - - C4');
    // The note just added is selected: clicking it again removes it.
    s = run([{ type: 'toggleAt', column: 0, position: -6, clef: 'bass' }], s);
    expect(show(satbValue(s)[0] as Slots)).toBe('- - - C4');
  });

  it('moves a note to another voice, swapping the two, and keeps it there', () => {
    let s = run([{ type: 'addMidi', midis: midi('C3 G3 E4 C5') }]);
    s = run(
      [
        { type: 'selectColumn', delta: 0 },
        { type: 'selectVoice', voice: 1 },
      ],
      s,
    );
    expect(s.selected).toEqual({ column: 0, voice: 1 });
    s = run([{ type: 'assignVoice', voice: 2 }], s);
    // G3 is now the alto, under the tenor's E4: a crossing, written on purpose.
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 E4 G3 C5');
    s = run([{ type: 'moveStep', delta: 1 }], s);
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 E4 A3 C5');
  });

  it('changes the selected note without changing its voice, and undoes', () => {
    let s = run([
      { type: 'addMidi', midis: midi('C3 G3 E4 C5') },
      { type: 'selectColumn', delta: 0 },
    ]);
    s = run([{ type: 'accidental', change: 1 }], s);
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 G3 E4 C♯5');
    s = run([{ type: 'undo' }], s);
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 G3 E4 C5');
  });

  it('typed letters fill the column near the last note, then a new column', () => {
    const s = run(
      (['C', 'E', 'G', 'C', 'D'] as const).map(
        (letter) => ({ type: 'addLetter', letter }) as const,
      ),
    );
    const [first, second] = satbValue(s);
    expect(first?.filter((p): p is Pitch => p !== null)).toHaveLength(4);
    expect(second?.filter((p) => p !== null)).toHaveLength(1);
  });

  it('deleting the selected note empties its voice', () => {
    const s = run([
      { type: 'addMidi', midis: midi('C3 G3 E4 C5') },
      { type: 'selectColumn', delta: 0 },
      { type: 'deleteSelected' },
    ]);
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 G3 E4 -');
    expect(s.selected?.voice).toBe(2);
  });

  it('over a given bass, played chords fill in above it, one column after another', () => {
    const given = ['C3', 'G2', 'C3'].map((b) => [parsePitch(b), null, null, null] as Slots);
    const start = initialSatb(given);
    expect(start.column).toBe(0);
    const s = run(
      [
        { type: 'addMidi', midis: midi('G3 E4 C5') },
        { type: 'addMidi', midis: midi('G3 D4 B4') },
        // The whole chord, bass and all, replaces what's there.
        { type: 'addMidi', midis: midi('C3 G3 E4 C5') },
      ],
      start,
    );
    expect(satbValue(s).map(show)).toEqual(['C3 G3 E4 C5', 'G2 G3 D4 B4', 'C3 G3 E4 C5']);
  });

  it('over a given bass, a chord with another bass replaces that column', () => {
    const given = ['C3', 'G2'].map((b) => [parsePitch(b), null, null, null] as Slots);
    const s = run([{ type: 'addMidi', midis: midi('E3 G3 C4 C5') }], initialSatb(given));
    expect(satbValue(s).map(show)).toEqual(['E3 G3 C4 C5', 'G2 - - -']);
  });

  it('undo puts the next chord back where it would have gone (review of M7a)', () => {
    const given = ['C3', 'F2', 'G2', 'C3'].map((b) => [parsePitch(b), null, null, null] as Slots);
    let s = run(
      [
        { type: 'addMidi', midis: midi('G3 E4 C5') },
        { type: 'addMidi', midis: midi('A3 F4 C5') },
        { type: 'undo' },
      ],
      initialSatb(given, true),
    );
    expect(satbValue(s).map(show)[1]).toBe('F2 - - -');
    s = run([{ type: 'addMidi', midis: midi('A3 F4 C5') }], s);
    expect(satbValue(s).map(show)).toEqual(['C3 G3 E4 C5', 'F2 A3 F4 C5', 'G2 - - -', 'C3 - - -']);
    s = run([{ type: 'undo' }, { type: 'redo' }, { type: 'addMidi', midis: midi('B3 D4 G4') }], s);
    expect(satbValue(s).map(show)[2]).toBe('G2 B3 D4 G4');
  });

  it('Clear goes back to the given bass, and to nothing without one', () => {
    const given = ['C3', 'G2'].map((b) => [parsePitch(b), null, null, null] as Slots);
    const s = run(
      [{ type: 'addMidi', midis: midi('G3 E4 C5') }, { type: 'clear' }],
      initialSatb(given, true),
    );
    expect(satbValue(s).map(show)).toEqual(['C3 - - -', 'G2 - - -']);
    expect(s.column).toBe(0);
    const free = run([{ type: 'addMidi', midis: midi('C3 G3 E4 C5') }, { type: 'clear' }]);
    expect(satbValue(free)).toEqual([]);
  });

  it('the whole chord played on the last given column replaces it, its bass in any octave', () => {
    const given = ['C3', 'G2'].map((b) => [parsePitch(b), null, null, null] as Slots);
    const s = run(
      [
        { type: 'addMidi', midis: midi('G3 E4 C5') },
        { type: 'addMidi', midis: midi('G3 B3 D4 G4') },
      ],
      initialSatb(given, true),
    );
    expect(satbValue(s).map(show)).toEqual(['C3 G3 E4 C5', 'G3 B3 D4 G4']);
    // Another bass altogether, on the last given column: still that column.
    const other = run(
      [
        { type: 'addMidi', midis: midi('G3 E4 C5') },
        { type: 'addMidi', midis: midi('B2 G3 D4 G4') },
      ],
      initialSatb(given, true),
    );
    expect(satbValue(other).map(show)).toEqual(['C3 G3 E4 C5', 'B2 G3 D4 G4']);
  });
});
