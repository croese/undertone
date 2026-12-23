import { key } from '../../../engine/key';
import { formatPitch, parsePitch } from '../../../engine/pitch';
import { formatRhythm, parseRhythm, parseTimeSignature } from '../../../engine/rhythm';
import {
  type EntryAction,
  type EntryContext,
  entryReducer,
  entryRhythm,
  entryValue,
  initialEntry,
  type EntryState,
  spellingOptions,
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

  it('offers every spelling of the selected note and applies the one picked', () => {
    const s = run([{ type: 'addMidi', midis: [68] }]);
    expect(spellingOptions(s).map(formatPitch)).toEqual(['G♯4', 'A♭4']);
    expect(selected(s)).toBe('A♭4');
    const spelled = run([{ type: 'spell', pitch: parsePitch('G#4') }], treble, s);
    expect(names(spelled)).toEqual(['G♯4']);
    expect(selected(spelled)).toBe('G♯4');
    expect(spelled.undo).toHaveLength(2);
    // A different sound, or the same spelling, changes nothing.
    expect(run([{ type: 'spell', pitch: parsePitch('A4') }], treble, s)).toBe(s);
    expect(run([{ type: 'spell', pitch: parsePitch('Ab4') }], treble, s)).toBe(s);
    // Doubles only for a note that is already one.
    expect(spellingOptions(run([{ type: 'addMidi', midis: [62] }])).map(formatPitch)).toEqual([
      'D4',
    ]);
    expect(spellingOptions(run([{ type: 'addMidi', midis: [64] }])).map(formatPitch)).toEqual([
      'E4',
      'F♭4',
    ]);
    const doubled = run([{ type: 'addMidi', midis: [62] }, { type: 'respell' }]);
    expect(spellingOptions(doubled).map(formatPitch)).toEqual(['C𝄪4', 'D4', 'E𝄫4']);
    expect(spellingOptions(initialEntry())).toEqual([]);
    expect(run([{ type: 'spell', pitch: parsePitch('Ab4') }])).toEqual(initialEntry());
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

  it('spells a played note like one the prompt names, in any octave, and leaves typed notes alone', () => {
    const ctx = { ...treble, playedAs: [parsePitch('D#4'), parsePitch('B#4')] };
    expect(names(run([{ type: 'addMidi', midis: [75] }], ctx))).toEqual(['D♯5']);
    expect(names(run([{ type: 'addMidi', midis: [60] }], ctx))).toEqual(['B♯3']);
    expect(names(run([{ type: 'addMidi', midis: [70] }], ctx))).toEqual(['B♭4']);
    const typed = run(
      [
        { type: 'addLetter', letter: 'E' },
        { type: 'accidental', change: -1 },
      ],
      ctx,
    );
    expect(names(typed)).toEqual(['E♭5']);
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

  it('types a melody one letter per column, after any given notes', () => {
    const melody: EntryContext = { ...treble, maxNotesPerColumn: 1, maxColumns: 3 };
    const s = run(
      [
        { type: 'addLetter', letter: 'A' },
        { type: 'addLetter', letter: 'B' },
        { type: 'addLetter', letter: 'C' },
      ],
      melody,
      initialEntry([[parsePitch('G4')]]),
    );
    // The third column is the last allowed, so C replaces B there.
    expect(names(s)).toEqual(['G4', 'A4', 'C5']);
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

describe('StaffEntry model: rhythm (M5b)', () => {
  const ts = parseTimeSignature('3/4');
  const rhythmOnly: EntryContext = {
    clef: 'treble',
    maxNotesPerColumn: 1,
    maxColumns: 16,
    rhythm: { timeSignature: ts, rhythmOnly: true },
  };
  const pitched: EntryContext = { ...treble, rhythm: { timeSignature: ts, rhythmOnly: false } };
  const text = (s: EntryState) => formatRhythm(entryRhythm(s));

  it('adds a note of each value typed on a rhythm-only staff, and repeats it with Space', () => {
    const s = run(
      [
        { type: 'duration', value: 'q' },
        { type: 'duration', value: '8' },
        { type: 'newColumn' },
        { type: 'addMidi', midis: [60] },
      ],
      rhythmOnly,
    );
    expect(text(s)).toBe('q 8 8 8');
    expect(s.input.value).toBe('8');
    // Letters don't add notes here.
    expect(text(run([{ type: 'addLetter', letter: 'C' }], rhythmOnly, s))).toBe('q 8 8 8');
  });

  it('dots, rests and ties the selected note', () => {
    const s = run(
      [
        { type: 'duration', value: 'q' },
        { type: 'dot' },
        { type: 'duration', value: '8' },
        { type: 'tie' },
        { type: 'duration', value: 'q' },
        { type: 'rest' },
      ],
      rhythmOnly,
    );
    expect(text(s)).toBe('q. 8~ rq');
    // A second dot, then none; a rest drops its tie.
    expect(text(run([{ type: 'dot' }], rhythmOnly, s))).toBe('q. 8~ rq.');
    const back = run([{ type: 'selectColumn', delta: -1 }, { type: 'rest' }], rhythmOnly, s);
    expect(text(back)).toBe('q. r8 rq');
  });

  it('writes triplets, or duplets in compound meters, while tuplet input is on', () => {
    const s = run(
      [
        { type: 'tuplet' },
        { type: 'duration', value: '8' },
        { type: 'newColumn' },
        { type: 'newColumn' },
        { type: 'tuplet' },
        { type: 'duration', value: 'h' },
      ],
      rhythmOnly,
    );
    expect(text(s)).toBe('3[8 8 8] h');
    const compound = {
      ...rhythmOnly,
      rhythm: { timeSignature: parseTimeSignature('6/8'), rhythmOnly: true },
    };
    expect(
      text(
        run(
          [{ type: 'tuplet' }, { type: 'duration', value: '8' }, { type: 'newColumn' }],
          compound,
        ),
      ),
    ).toBe('2[8 8]');
  });

  it('inserts after the selected note, and deleting selects the one before', () => {
    let s = run(
      [
        { type: 'duration', value: 'q' },
        { type: 'duration', value: 'h' },
        { type: 'selectColumn', delta: -1 },
        { type: 'duration', value: '8' },
      ],
      rhythmOnly,
    );
    expect(text(s)).toBe('q 8 h');
    s = run([{ type: 'deleteSelected' }, { type: 'duration', value: '16' }], rhythmOnly, s);
    expect(text(s)).toBe('q 16 h');
  });

  it('clicks select a note, remove it when clicked again, and add one past the end', () => {
    let s = run([{ type: 'toggleAt', column: 0, position: 3 }], rhythmOnly);
    expect(text(s)).toBe('q');
    s = run(
      [
        { type: 'toggleAt', column: 1, position: -2 },
        { type: 'toggleAt', column: 0, position: 0 },
      ],
      rhythmOnly,
      s,
    );
    expect(s.selected?.column).toBe(0);
    expect(text(run([{ type: 'toggleAt', column: 0, position: 0 }], rhythmOnly, s))).toBe('q');
  });

  it('starts from given events, and undo restores rhythms too', () => {
    const start = initialEntry([], parseRhythm('q r8 8'));
    expect(text(start)).toBe('q r8 8');
    const s = run(
      [{ type: 'duration', value: 'q' }, { type: 'dot' }, { type: 'undo' }],
      rhythmOnly,
      start,
    );
    expect(text(s)).toBe('q r8 8 q');
    expect(text(run([{ type: 'undo' }], rhythmOnly, s))).toBe('q r8 8');
    expect(text(run([{ type: 'clear' }], rhythmOnly, s))).toBe('');
  });

  it('gives pitched notes the input value, and changes the selected one', () => {
    const s = run(
      [
        { type: 'duration', value: 'h' },
        { type: 'addLetter', letter: 'C' },
        { type: 'newColumn' },
        { type: 'addLetter', letter: 'D' },
        { type: 'duration', value: 'q' },
      ],
      pitched,
    );
    expect(names(s)).toEqual(['C5', 'D5']);
    expect(text(s)).toBe('h q');
    // Without rhythm, durations are ignored.
    expect(run([{ type: 'duration', value: 'h' }]).rhythm).toEqual([]);
  });
});

describe('StaffEntry model: locked columns (M10)', () => {
  const ctx: EntryContext = {
    clef: 'bass',
    maxNotesPerColumn: 1,
    maxColumns: 3,
    lockedColumns: 1,
  };
  const given = parsePitch('C3');
  const start = initialEntry([[given]]);
  const after = (...actions: EntryAction[]) =>
    actions.reduce((s, a) => entryReducer(s, a, ctx), start);
  const bass = (s: EntryState) => entryValue(s).map((c) => c.map(formatPitch).join('+'));
  const letters: EntryAction[] = [
    { type: 'addLetter', letter: 'F' },
    { type: 'addLetter', letter: 'G' },
  ];

  it('nothing selects, replaces, moves, respells or deletes the given note', () => {
    const tries: EntryAction[] = [
      // On the bass staff's lines and spaces, C3 is -1 (D3, the middle line, is 0).
      { type: 'toggleAt', column: 0, position: -1 },
      { type: 'toggleAt', column: 0, position: 2 },
      { type: 'selectColumn', delta: -5 },
      { type: 'selectNote', delta: 1 },
    ];
    for (const from of [[], letters])
      for (const t of tries) {
        const s = after(
          ...from,
          t,
          { type: 'moveStep', delta: 1 },
          { type: 'moveOctave', delta: -1 },
          { type: 'accidental', change: 1 },
          { type: 'respell' },
          { type: 'deleteSelected' },
          { type: 'deleteSelected' },
          { type: 'deleteSelected' },
        );
        expect(bass(s)[0]).toBe('C3');
        expect(s.selected?.column).not.toBe(0);
      }
    expect(after({ type: 'set', columns: [] })).toBe(start);
  });

  it('Clear goes back to the given note, and can be undone', () => {
    const cleared = after(...letters, { type: 'clear' });
    expect(bass(cleared)).toEqual(['C3']);
    expect(bass(entryReducer(cleared, letters[0] as EntryAction, ctx))).toEqual(['C3', 'F3']);
    expect(bass(entryReducer(cleared, { type: 'undo' }, ctx))).toEqual(['C3', 'F3', 'G3']);
    expect(after({ type: 'clear' })).toBe(start);
  });
});

describe('StaffEntry model: a locked column’s rhythm', () => {
  const ctx: EntryContext = {
    clef: 'treble',
    maxNotesPerColumn: 1,
    maxColumns: 8,
    lockedColumns: 1,
    rhythm: { timeSignature: parseTimeSignature('4/4'), rhythmOnly: false },
  };
  const start = initialEntry([[parsePitch('G4')]], parseRhythm('h.'));
  const after = (...actions: EntryAction[]) =>
    actions.reduce((s, a) => entryReducer(s, a, ctx), start);

  it('nothing changes it: values, dots, rests, ties, Clear or undo', () => {
    const changes: EntryAction[] = [{ type: 'dot' }, { type: 'rest' }, { type: 'tie' }];
    for (const c of changes) expect(after(c)).toBe(start);
    const all = after({ type: 'duration', value: '8' }, ...changes, {
      type: 'addLetter',
      letter: 'A',
    });
    // The value picked is for the next note.
    expect(formatRhythm(entryRhythm(all))).toBe('h. 8');
    const cleared = entryReducer(all, { type: 'clear' }, ctx);
    expect(formatRhythm(entryRhythm(cleared))).toBe('h.');
    expect(formatRhythm(entryRhythm(entryReducer(cleared, { type: 'undo' }, ctx)))).toBe('h. 8');
  });
});

describe('StaffEntry model: locked columns on a rhythm-only staff', () => {
  const ctx: EntryContext = {
    clef: 'treble',
    maxNotesPerColumn: 1,
    maxColumns: 12,
    lockedColumns: 2,
    rhythm: { timeSignature: parseTimeSignature('4/4'), rhythmOnly: true },
  };
  const start = initialEntry([], parseRhythm('q 8'));
  const after = (...actions: EntryAction[]) =>
    actions.reduce((s, a) => entryReducer(s, a, ctx), start);
  const written = (s: EntryState) => formatRhythm(entryRhythm(s));
  const add = (value: '8' | 'q' | 'h'): EntryAction => ({ type: 'duration', value });

  it('the given start can’t be changed, deleted or cleared', () => {
    const select: EntryAction[] = [
      { type: 'toggleAt', column: 0, position: 0 },
      { type: 'selectColumn', delta: -5 },
    ];
    const change: EntryAction[] = [
      { type: 'dot' },
      { type: 'rest' },
      { type: 'tie' },
      { type: 'deleteSelected' },
      { type: 'toggleAt', column: 1, position: 0 },
      { type: 'toggleAt', column: 1, position: 0 },
    ];
    expect(written(after(...change))).toBe('q 8');
    for (const s of select) expect(written(after(add('h'), s, ...change))).toBe('q 8 h');
    expect(written(after(add('h'), { type: 'clear' }))).toBe('q 8');
    expect(after({ type: 'clear' })).toBe(start);
  });

  it('new notes go after the given ones, never between them', () => {
    expect(written(after(add('h'), { type: 'toggleAt', column: 0, position: 0 }, add('8')))).toBe(
      'q 8 8 h',
    );
  });

  it('replacing the first note written keeps its place', () => {
    const s = after(
      add('h'),
      add('q'),
      { type: 'selectColumn', delta: -1 },
      { type: 'deleteSelected' },
      add('8'),
    );
    expect(written(s)).toBe('q 8 8 q');
  });
});
