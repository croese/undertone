import { key } from '../../../engine/key';
import { formatPitch, parsePitch, type Pitch, pitchToMidi } from '../../../engine/pitch';
import {
  assignByRegister,
  completeVoices,
  initialSatb,
  nctMenu,
  type SatbAction,
  satbReducer,
  type SatbState,
  satbNcts,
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

  it('a played chord replaces a column only when it holds its notes (review of M7b)', () => {
    // C3 and G3 one at a time, then E4 C5 G5 together: not the same notes, and five don't fit, so a new column.
    const repro = run([
      { type: 'addMidi', midis: midi('C3') },
      { type: 'addMidi', midis: midi('G3') },
      { type: 'addMidi', midis: midi('E4 C5 G5') },
    ]);
    expect(show(satbValue(repro)[0] as Slots)).toBe('C3 G3 - -');
    expect(satbValue(repro)).toHaveLength(2);
    expect(repro.column).toBe(1);
    // Three upper notes over a lone bass: added.
    const added = run([
      { type: 'addMidi', midis: midi('C3') },
      { type: 'addMidi', midis: midi('G3 E4 C5') },
    ]);
    expect(satbValue(added).map(show)).toEqual(['C3 G3 E4 C5']);
    // The same notes again, or the bass an octave away (still the bass), when they don't fit: replaced.
    const octave = run([
      { type: 'addMidi', midis: midi('C3') },
      { type: 'addMidi', midis: midi('G3') },
      { type: 'addMidi', midis: midi('C2 G3 E4 C5') },
    ]);
    expect(satbValue(octave).map(show)).toEqual(['C2 G3 E4 C5']);
    const again = run([
      { type: 'addMidi', midis: midi('C3') },
      { type: 'addMidi', midis: midi('G3') },
      { type: 'addMidi', midis: midi('C3 G3 E4 C5') },
    ]);
    expect(satbValue(again).map(show)).toEqual(['C3 G3 E4 C5']);
    // A C an octave up is the tenor's note now, not the bass's: no replacing, and it doesn't fit.
    const role = run([
      { type: 'addMidi', midis: midi('C3') },
      { type: 'addMidi', midis: midi('G3') },
      { type: 'addMidi', midis: midi('E3') },
      { type: 'addMidi', midis: midi('G2 C4 E4 G4') },
    ]);
    expect(show(satbValue(role)[0] as Slots)).toBe('C3 E3 G3 -');
    expect(satbValue(role)).toHaveLength(2);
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

describe('non-chord tones (M7b)', () => {
  const given = (text: string): Slots[] => text.split(' / ').map((c) => ps(c) as unknown as Slots);
  // I – IV – V – I in C.
  const chorale = given('C3 G3 E4 C5 / F2 A3 F4 C5 / G2 G3 D4 B4 / C3 G3 E4 C5');
  const locked = { ...ctx, notesLocked: true };
  const runLocked = (actions: SatbAction[], state = initialSatb(chorale, true)) =>
    actions.reduce((st, a) => satbReducer(st, a, locked), state);
  const menuIds = (st: SatbState) =>
    nctMenu(st, ctx.key).map((o) => `${o.id} ${formatPitch(o.embellishment.pitch)}`);

  it('offers what fits the selected note', () => {
    // The cursor starts on the last chord: V's B4 rose to C5, so a retardation or an appoggiatura.
    const last = runLocked([{ type: 'selectVoice', voice: 3 }]);
    expect(menuIds(last)).toEqual(['retardation B4', 'appoggiatura D5']);
    // The soprano holds C5 from I to IV: upper and lower neighbours.
    const first = runLocked([
      { type: 'selectColumn', delta: -3 },
      { type: 'selectVoice', voice: 3 },
    ]);
    expect(menuIds(first)).toEqual(['upperNeighbor D5', 'lowerNeighbor B4']);
    // IV's alto F4: it falls a 3rd to D4 next (a passing tone), and rose a step from E4 (hold E4 over, a
    // retardation, or leap past F4 to G4, an appoggiatura).
    const alto = runLocked([
      { type: 'selectColumn', delta: -2 },
      { type: 'selectVoice', voice: 2 },
    ]);
    expect(menuIds(alto)).toEqual(['passing E4', 'retardation E4', 'appoggiatura G4']);
  });

  it('sets, undoes and removes an NCT; locked notes stay put', () => {
    const nct = { pitch: parsePitch('D5'), onBeat: false };
    let s = runLocked([{ type: 'setNct', column: 0, voice: 3, nct }]);
    expect(satbNcts(s)[0]?.[3]).toEqual(nct);
    // Notes can't be changed, added or deleted; Backspace takes the NCT away.
    s = runLocked(
      [
        { type: 'moveStep', delta: 1 },
        { type: 'addMidi', midis: midi('C3 E4 G4 C5') },
        { type: 'deleteSelected' },
      ],
      s,
    );
    expect(satbValue(s).map(show)).toEqual(chorale.map(show));
    expect(satbNcts(s)[0]?.[3]).toBeNull();
    s = runLocked([{ type: 'undo' }], s);
    expect(satbNcts(s)[0]?.[3]).toEqual(nct);
    // "Remove all" (Clear) goes back to the given notes with no NCTs.
    s = runLocked([{ type: 'clear' }], s);
    expect(
      satbNcts(s)
        .flat()
        .every((e) => e === null),
    ).toBe(true);
    expect(satbValue(s).map(show)).toEqual(chorale.map(show));
  });

  it('drops an NCT with its note, and keeps the others with their columns', () => {
    const nct = { pitch: parsePitch('A3'), onBeat: false };
    let s = initialSatb(chorale);
    s = run(
      [
        { type: 'setNct', column: 2, voice: 1, nct },
        // Empty column 1 note by note: it disappears, and V's NCT moves with V to column 1.
        ...[0, 1, 2, 3].flatMap((voice): SatbAction[] => [
          { type: 'selectColumn', delta: 1 - s.column },
          { type: 'selectVoice', voice },
          { type: 'deleteSelected' },
        ]),
      ],
      s,
    );
    expect(satbValue(s).length).toBe(3);
    expect(satbNcts(s)[1]?.[1]).toEqual(nct);
  });

  // Review of M7b: an NCT follows its chord tone.
  const upper = { pitch: parsePitch('D5'), onBeat: false };
  const withNeighbour = () =>
    run([{ type: 'setNct', column: 0, voice: 3, nct: upper }], initialSatb(chorale));

  it('moves the NCTs with their notes when two voices swap', () => {
    const alto = { pitch: parsePitch('F4'), onBeat: false };
    const s = run(
      [
        { type: 'setNct', column: 0, voice: 2, nct: alto },
        { type: 'selectColumn', delta: -3 },
        { type: 'selectVoice', voice: 3 },
        { type: 'assignVoice', voice: 2 },
      ],
      withNeighbour(),
    );
    expect(show(satbValue(s)[0] as Slots)).toBe('C3 G3 C5 E4');
    expect(satbNcts(s)[0]?.[2]).toEqual(upper);
    expect(satbNcts(s)[0]?.[3]).toEqual(alto);
  });

  it("drops a note's NCT when the note changes, and keeps the others", () => {
    const select: SatbAction[] = [
      { type: 'selectColumn', delta: -3 },
      { type: 'selectVoice', voice: 3 },
    ];
    for (const change of [
      { type: 'moveStep', delta: 1 },
      { type: 'moveOctave', delta: -1 },
      { type: 'accidental', change: 1 },
      { type: 'respell' },
    ] as SatbAction[]) {
      const s = run([...select, change], withNeighbour());
      expect(satbNcts(s)[0]?.[3], change.type).toBeNull();
    }
    // Selecting it again, or changing another voice, keeps it.
    const kept = run(
      [...select, { type: 'selectVoice', voice: 2 }, { type: 'moveStep', delta: 1 }],
      withNeighbour(),
    );
    expect(satbNcts(kept)[0]?.[3]).toEqual(upper);
    // A chord played into a column: filling in around the soprano keeps its NCT; the chord played again with
    // the soprano an octave up gives it a new note, and the NCT goes.
    const filled = run(
      [
        { type: 'addMidi', midis: midi('C3 C5') },
        { type: 'setNct', column: 0, voice: 3, nct: upper },
        { type: 'addMidi', midis: midi('E4 G4') },
      ],
      initialSatb(),
    );
    expect(show(satbValue(filled)[0] as Slots)).toBe('C3 E4 G4 C5');
    expect(satbNcts(filled)[0]?.[3]).toEqual(upper);
    const again = run(
      [
        { type: 'addMidi', midis: midi('C3 C5') },
        { type: 'setNct', column: 0, voice: 3, nct: upper },
        { type: 'addMidi', midis: midi('C3 E4 G4 C6') },
      ],
      initialSatb(),
    );
    expect(show(satbValue(again)[0] as Slots)).toBe('C3 E4 G4 C6');
    expect(satbNcts(again)[0]?.[3]).toBeNull();
    // A note added above the soprano re-sorts the column by register: C5 becomes the alto, and the NCT that
    // was the soprano's goes rather than land on another note.
    const resorted = run(
      [
        { type: 'addMidi', midis: midi('C3 C5') },
        { type: 'setNct', column: 0, voice: 3, nct: upper },
        { type: 'addMidi', midis: midi('E5') },
      ],
      initialSatb(),
    );
    expect(show(satbValue(resorted)[0] as Slots)).toBe('C3 - C5 E5');
    expect(satbNcts(resorted)[0]?.every((e) => e === null)).toBe(true);
  });
});
