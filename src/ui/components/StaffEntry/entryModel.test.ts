import { key } from '../../../engine/key';
import { formatPitch, parsePitch } from '../../../engine/pitch';
import {
  type EntryAction,
  type EntryContext,
  entryReducer,
  entryValue,
  initialEntry,
  type EntryState,
} from './entryModel';

const treble: EntryContext = { clef: 'treble', maxNotesPerColumn: 6, maxColumns: 8 };

function run(
  actions: EntryAction[],
  ctx: EntryContext = treble,
  start: EntryState = initialEntry(),
) {
  return actions.reduce((s, a) => entryReducer(s, a, ctx), start);
}
const names = (s: EntryState) => entryValue(s).map((c) => c.map(formatPitch).join(' '));
const selected = (s: EntryState) =>
  s.selected
    ? formatPitch(s.columns[s.selected.column]?.[s.selected.note] ?? parsePitch('C0'))
    : null;

describe('StaffEntry model', () => {
  it('places notes by clicking lines and spaces, using the key signature', () => {
    const s = run([{ type: 'toggleAt', column: 0, position: 0 }], {
      ...treble,
      key: key('F', 'major'),
    });
    expect(names(s)).toEqual(['B♭4']);
    expect(selected(s)).toBe('B♭4');
  });

  it('builds chords in a column, sorted lowest first', () => {
    const s = run([
      { type: 'toggleAt', column: 0, position: 2 },
      { type: 'toggleAt', column: 0, position: -2 },
      { type: 'toggleAt', column: 0, position: 0 },
    ]);
    expect(names(s)).toEqual(['G4 B4 D5']);
  });

  it('selects an existing note on the first click and removes it on the second', () => {
    let s = run([
      { type: 'toggleAt', column: 0, position: 0 },
      { type: 'toggleAt', column: 0, position: 2 },
      { type: 'toggleAt', column: 0, position: 0 },
    ]);
    expect(selected(s)).toBe('B4');
    s = entryReducer(s, { type: 'toggleAt', column: 0, position: 0 }, treble);
    expect(names(s)).toEqual(['D5']);
  });

  it('enters notes on the clicked staff of a grand staff', () => {
    const s = run([{ type: 'toggleAt', column: 0, position: 0, clef: 'bass' }]);
    expect(names(s)).toEqual(['D3']);
  });

  it('types letter names as the nearest such note to the last one (like LilyPond relative mode)', () => {
    const s = run([
      { type: 'addLetter', letter: 'B' },
      { type: 'addLetter', letter: 'D' },
      { type: 'addLetter', letter: 'G' },
    ]);
    expect(names(s)).toEqual(['B4 D5 G5']);
  });

  it('changes accidentals, naturals, steps and octaves of the selected note', () => {
    const s = run([
      { type: 'addLetter', letter: 'F' },
      { type: 'accidental', change: 1 },
    ]);
    expect(selected(s)).toBe('F♯4');
    expect(selected(run([{ type: 'accidental', change: 1 }], treble, s))).toBe('F𝄪4');
    expect(
      selected(
        run(
          [
            { type: 'accidental', change: 1 },
            { type: 'accidental', change: 1 },
          ],
          treble,
          s,
        ),
      ),
    ).toBe('F𝄪4');
    expect(selected(run([{ type: 'natural' }], treble, s))).toBe('F4');
    expect(selected(run([{ type: 'moveStep', delta: -1 }], treble, s))).toBe('E4');
    expect(selected(run([{ type: 'moveOctave', delta: -1 }], treble, s))).toBe('F♯3');
    // Too far off the staff: ignored.
    expect(selected(run([{ type: 'moveOctave', delta: 4 }], treble, s))).toBe('F♯4');
  });

  it('respells the selected note through its enharmonic spellings', () => {
    const s = run([{ type: 'addMidi', midis: [63] }]);
    expect(selected(s)).toBe('E♭4');
    expect(selected(run([{ type: 'respell' }], treble, s))).toBe('F𝄫4');
    expect(selected(run([{ type: 'respell' }, { type: 'respell' }], treble, s))).toBe('D♯4');
  });

  it('spells MIDI chords by context (PLAN §5) and puts each in a new column', () => {
    const ctx = { ...treble, key: key('g♯', 'minor') };
    const s = run(
      [
        { type: 'addMidi', midis: [63, 67, 70] },
        { type: 'addMidi', midis: [68] },
      ],
      ctx,
    );
    expect(names(s)).toEqual(['D♯4 F𝄪4 A♯4', 'G♯4']);
  });

  it('moves between columns and notes, and adds columns', () => {
    let s = run([
      { type: 'addLetter', letter: 'C' },
      { type: 'newColumn' },
      { type: 'addLetter', letter: 'E' },
    ]);
    expect(names(s)).toEqual(['C5', 'E5']);
    s = run([{ type: 'selectColumn', delta: -1 }], treble, s);
    expect(s.column).toBe(0);
    s = run(
      [
        { type: 'addLetter', letter: 'G' },
        { type: 'selectNote', delta: 1 },
      ],
      treble,
      s,
    );
    expect(selected(s)).toBe('C5');
    // newColumn on an empty column does nothing.
    const empty = run([{ type: 'newColumn' }]);
    expect(empty.columns).toEqual([]);
  });

  it('deletes notes and drops emptied columns', () => {
    let s = run([
      { type: 'addLetter', letter: 'C' },
      { type: 'newColumn' },
      { type: 'addLetter', letter: 'E' },
      { type: 'selectColumn', delta: -1 },
    ]);
    s = run([{ type: 'deleteSelected' }], treble, s);
    expect(names(s)).toEqual(['E5']);
    s = run([{ type: 'deleteSelected' }], treble, s);
    expect(names(s)).toEqual([]);
  });

  it('undoes and redoes', () => {
    let s = run([
      { type: 'addLetter', letter: 'C' },
      { type: 'addLetter', letter: 'E' },
    ]);
    s = run([{ type: 'undo' }], treble, s);
    expect(names(s)).toEqual(['C5']);
    s = run([{ type: 'redo' }], treble, s);
    expect(names(s)).toEqual(['C5 E5']);
    s = run([{ type: 'clear' }, { type: 'undo' }], treble, s);
    expect(names(s)).toEqual(['C5 E5']);
    expect(run([{ type: 'undo' }, { type: 'redo' }, { type: 'redo' }]).columns).toEqual([]);
  });

  it('respects column and note limits', () => {
    const single: EntryContext = { ...treble, maxNotesPerColumn: 1, maxColumns: 1 };
    const s = run(
      [
        { type: 'addLetter', letter: 'C' },
        { type: 'addLetter', letter: 'E' },
        { type: 'newColumn' },
      ],
      single,
    );
    expect(names(s)).toEqual(['E5']);
    const two: EntryContext = { ...treble, maxNotesPerColumn: 2 };
    expect(names(run([{ type: 'addMidi', midis: [60, 64, 67] }], two))).toEqual(['C4 E4']);
    expect(
      names(
        run(
          [
            { type: 'addLetter', letter: 'C' },
            { type: 'addLetter', letter: 'E' },
            { type: 'addLetter', letter: 'G' },
          ],
          two,
        ),
      ),
    ).toEqual(['C5 E5']);
  });

  it('ignores edits with nothing selected', () => {
    const s = initialEntry();
    for (const a of [
      { type: 'moveStep', delta: 1 },
      { type: 'accidental', change: 1 },
      { type: 'natural' },
      { type: 'respell' },
      { type: 'deleteSelected' },
      { type: 'selectColumn', delta: 1 },
      { type: 'selectNote', delta: 1 },
      { type: 'clear' },
      { type: 'addMidi', midis: [] },
    ] as EntryAction[]) {
      expect(entryReducer(s, a, treble)).toBe(s);
    }
  });

  it('can be set from outside', () => {
    const s = run([{ type: 'set', columns: [[parsePitch('E4'), parsePitch('C4')]] }]);
    expect(names(s)).toEqual(['C4 E4']);
    expect(entryValue(initialEntry([[parsePitch('C4')], []]))).toHaveLength(1);
  });
});
