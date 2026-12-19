import { playRange } from './playRange';

describe('playRange', () => {
  it('widens a played answer to whole octaves, C to C', () => {
    expect(playRange({ kind: 'notes', midis: [40] })).toEqual([36, 48]); // E2 → C2–C3
    expect(playRange({ kind: 'steps', steps: [[43], [47, 50, 55]] })).toEqual([36, 60]);
    expect(playRange({ kind: 'notes', midis: [48, 60] })).toEqual([48, 60]);
  });

  it('covers a dictated bass line, which can be played in', () => {
    const c3 = { letter: 'C', accidental: 0, octave: 3 } as const;
    const f2 = { letter: 'F', accidental: 0, octave: 2 } as const;
    expect(playRange({ kind: 'bassNumerals', bass: [c3, f2], numerals: ['I', 'IV'] })).toEqual([
      36, 48,
    ]);
  });

  it('is null for answers that are not played', () => {
    expect(playRange({ kind: 'choice', id: 'x' })).toBeNull();
    expect(playRange({ kind: 'notes', midis: [] })).toBeNull();
  });
});
