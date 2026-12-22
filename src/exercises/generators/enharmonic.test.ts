import { formatPitchName, parsePitch, parsePitchName, pitchClass } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { type EnharmonicData, enharmonicGenerator as gen } from './enharmonic';

const LEVELS = ['black', 'white', 'double'] as const;

function written(pitch: string, other: string): Question<EnharmonicData> {
  return {
    id: 'x',
    generator: 'enharmonic',
    mode: 'write',
    prompt: { text: '' },
    input: { kind: 'staff', clef: 'treble', given: [], maxColumns: 1, maxNotesPerColumn: 1 },
    data: { pitch: parsePitch(pitch), clef: 'treble', other: parsePitch(other) },
  };
}
const write = (q: Question<EnharmonicData>, ...notes: string[]) =>
  gen.check(q, { kind: 'staff', columns: [notes.map(parsePitch)] });

describe('enharmonic questions', () => {
  it.each(LEVELS)('offers one right name among four different ones (%s)', (names) => {
    const params = gen.parse({ names, clefs: ['treble', 'bass'] });
    for (let seed = 0; seed < 300; seed++) {
      const q = gen.generate(createRng(seed), params, 'read');
      if (q.input.kind !== 'choice') throw new Error('expected a choice');
      const ids = q.input.options.map((o) => o.id);
      expect(new Set(ids).size, q.id).toBe(4);
      const right = ids.filter((id) => pitchClass(parsePitchName(id)) === pitchClass(q.data.pitch));
      expect(right, q.id).toEqual([formatPitchName(q.data.other)]);
      expect(right[0]).not.toBe(formatPitchName(q.data.pitch));
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
  });

  it('keeps each level to its names', () => {
    const shown = (names: (typeof LEVELS)[number]) =>
      Array.from({ length: 200 }, (_, s) => {
        const { pitch, other } = gen.generate(createRng(s), gen.parse({ names }), 'read').data;
        return [formatPitchName(pitch), formatPitchName(other)];
      }).flat();
    expect(shown('black').every((n) => /^[A-G][♯♭]$/.test(n))).toBe(true);
    expect(shown('white')).toEqual(expect.arrayContaining(['E♯', 'C♭', 'F♯']));
    expect(shown('white').some((n) => /𝄪|𝄫/.test(n))).toBe(false);
    expect(shown('double').some((n) => /𝄪|𝄫/.test(n))).toBe(true);
  });

  it('explains a wrong choice by where each name comes from', () => {
    const q = { ...written('F#4', 'Gb4'), mode: 'read' as const };
    const r = gen.check(q, { kind: 'choice', id: 'G♯' });
    expect(r.feedback.message).toBe(
      'F♯ is also G♭, not G♯. F♯ is a half step above F, and G♭ is a half step below G: the same key.',
    );
    expect(r.confusion).toEqual({ topic: 'enharmonic', expected: 'F♯', given: 'G♯' });
  });

  it('accepts any other spelling when writing', () => {
    const q = written('E4', 'Fb4');
    expect(write(q, 'Fb4').correct).toBe(true);
    const double = write(q, 'D##4');
    expect(double.correct).toBe(true);
    expect(double.feedback.message).toContain('D𝄪 is two half steps above D');
    expect(double.feedback.answer.columns[1]?.notes[0]?.pitch).toEqual(parsePitch('D##4'));
  });

  it('tells a copied note, a wrong octave, a wrong key and a missing note apart', () => {
    const q = written('C4', 'B#3');
    expect(write(q, 'C4').feedback.message).toMatch(/^That's C4 again\. Use another letter/);
    expect(write(q, 'B#4').feedback.message).toMatch(/^Right name, wrong octave.*Write B♯3\.$/);
    expect(write(q, 'B3').feedback.message).toMatch(/^B3 is 1 half step lower than C4\./);
    expect(write(q).feedback.message).toBe('Write one note that sounds the same as C4.');
    for (const notes of [['C4'], ['B#4'], ['B3'], []])
      expect(write(q, ...notes).correct).toBe(false);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(written('C4', 'B#3'), { kind: 'notes', midis: [60] })).toThrow();
  });
});
