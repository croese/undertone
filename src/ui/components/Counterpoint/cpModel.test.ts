import { modeKey, type CpExercise } from '../../../engine/counterpoint';
import { formatPitch, type Letter, parsePitch, parsePitchName } from '../../../engine/pitch';
import { cpEntryReducer, type CpEntryAction, type CpEntryContext, initialCpEntry } from './cpModel';

const mode = { final: parsePitchName('D'), mode: 'dorian' } as const;
const exercise: CpExercise = {
  cf: 'D4 F4 E4 D4'.split(' ').map(parsePitch),
  mode,
  species: 1,
  cfAbove: false,
};
const ctx: CpEntryContext = { exercise, key: modeKey(mode), clef: 'treble' };

function run(actions: CpEntryAction[], state = initialCpEntry(4)) {
  return actions.reduce((s, a) => cpEntryReducer(s, a, ctx), state);
}
const show = (s: ReturnType<typeof run>) =>
  s.notes.map((p) => (p ? formatPitch(p) : '-')).join(' ');

describe('counterpoint entry', () => {
  it('writes letters left to right, each near the note before, starting an octave above the c.f.', () => {
    const s = run(
      ['D', 'A', 'G', 'F'].map((l) => ({ type: 'addLetter', letter: l as Letter }) as const),
    );
    expect(show(s)).toBe('D5 A4 G4 F4');
    expect(s.selected).toBe(3);
  });

  it('changes the selected note with the arrows and accidentals', () => {
    let s = run([
      { type: 'addLetter', letter: 'D' },
      { type: 'addLetter', letter: 'C' },
    ]);
    s = run([{ type: 'accidental', change: 1 }], s);
    expect(show(s)).toBe('D5 C♯5 - -');
    s = run([{ type: 'moveStep', delta: 1 }], s);
    // A step up from C♯ is D as the key signature has it.
    expect(show(s)).toBe('D5 D5 - -');
    s = run([{ type: 'moveOctave', delta: -1 }, { type: 'natural' }], s);
    expect(show(s)).toBe('D5 D4 - -');
  });

  it('spells a played key in the mode and writes the top note of a chord above the c.f.', () => {
    const s = run([
      { type: 'addMidi', midis: [74] },
      { type: 'addMidi', midis: [61, 73] },
    ]);
    expect(show(s)).toBe('D5 C♯5 - -');
  });

  it('a click puts a note in a slot, and a second click on it takes it away', () => {
    // Treble: position 0 is B4, +3 is E5.
    let s = run([{ type: 'toggleAt', column: 2, position: 3 }]);
    expect(show(s)).toBe('- - E5 -');
    expect(s.selected).toBe(2);
    s = run([{ type: 'toggleAt', column: 2, position: 3 }], s);
    expect(show(s)).toBe('- - - -');
  });

  it('selects, deletes and writes into the gap, and undoes', () => {
    let s = run(['D', 'A', 'G'].map((l) => ({ type: 'addLetter', letter: l as Letter }) as const));
    s = run([{ type: 'select', slot: 1 }, { type: 'deleteSelected' }], s);
    expect(show(s)).toBe('D5 - G4 -');
    s = run([{ type: 'addLetter', letter: 'F' }], s);
    expect(show(s)).toBe('D5 F5 G4 -');
    s = run([{ type: 'undo' }, { type: 'undo' }], s);
    expect(show(s)).toBe('D5 A4 G4 -');
    s = run([{ type: 'redo' }], s);
    expect(show(s)).toBe('D5 - G4 -');
    s = run([{ type: 'clear' }], s);
    expect(show(s)).toBe('- - - -');
  });

  it('ignores rhythm keys and stays in range', () => {
    const s = run([
      { type: 'addLetter', letter: 'D' },
      { type: 'duration', value: 'h' },
      { type: 'moveOctave', delta: 3 },
    ]);
    expect(show(s)).toBe('D5 - - -');
  });
});
