import { formatPitchName, parsePitch, pitchToMidi, staffStep } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import { type StepData, stepGenerator as gen } from './step';

const ALL = { clefs: ['treble', 'bass'], directions: ['up', 'down'], blackKeys: true };
const many = (params: object, mode: Mode) =>
  Array.from({ length: 300 }, (_, seed) => gen.generate(createRng(seed), gen.parse(params), mode));

function asked(
  start: string,
  end: string,
  size: StepData['size'],
  kinds = false,
): Question<StepData> {
  return {
    id: 'x',
    generator: 'step',
    mode: 'write',
    prompt: { text: '' },
    input: { kind: 'staff', clef: 'treble', given: [], maxColumns: 2, maxNotesPerColumn: 1 },
    data: { start: parsePitch(start), end: parsePitch(end), size, clef: 'treble', kinds },
  };
}
const write = (q: Question<StepData>, ...notes: string[]) =>
  gen.check(q, { kind: 'staff', columns: notes.map((n) => [parsePitch(n)]) });
const play = (q: Question<StepData>, ...notes: string[]) =>
  gen.check(q, { kind: 'notes', midis: notes.map((n) => pitchToMidi(parsePitch(n))) });

describe('half and whole step questions', () => {
  it.each(['read', 'write', 'hear', 'play'] as const)(
    'asks what it says, and solves it (%s)',
    (mode) => {
      for (const params of [{}, ALL, { ...ALL, kinds: true }])
        for (const q of many(params, mode)) {
          const { start, end, size } = q.data;
          const far = Math.abs(pitchToMidi(end) - pitchToMidi(start));
          const letters = Math.abs(staffStep(end) - staffStep(start));
          expect([far, letters], q.id).toEqual(
            { diatonic: [1, 1], chromatic: [1, 0], whole: [2, 1], wider: [3, 2] }[size],
          );
          if (mode === 'write' || mode === 'play') expect(size).not.toBe('wider');
          expect(gen.check(q, gen.solve(q)).correct, q.id).toBe(true);
          if (q.input.kind === 'choice') {
            expect(q.input.options).toHaveLength(3);
            for (const o of q.input.options)
              expect(gen.check(q, { kind: 'choice', id: o.id }).correct).toBe(
                o.id === (gen.solve(q) as { id: string }).id,
              );
          }
        }
    },
  );

  it('keeps each level to its notes', () => {
    const starts = (params: object) =>
      many(params, 'read').map((q) => formatPitchName(q.data.start));
    expect(starts({}).every((n) => n.length === 1)).toBe(true);
    expect(many({}, 'read').every((q) => pitchToMidi(q.data.end) > pitchToMidi(q.data.start))).toBe(
      true,
    );
    expect(starts(ALL)).toEqual(expect.arrayContaining(['F♯', 'B♭']));
    const odd = /^(E♯|B♯|F♭|C♭)$/;
    expect(starts(ALL).some((n) => odd.test(n))).toBe(false);
    expect(starts({ ...ALL, kinds: true }).some((n) => odd.test(n))).toBe(true);
  });

  it('never tells the two half steps apart by ear, where they sound the same', () => {
    for (const q of many({ ...ALL, kinds: true }, 'hear'))
      expect(q.input.kind === 'choice' && q.input.options.map((o) => o.id)).toEqual([
        'half',
        'whole',
        'wider',
      ]);
  });

  it('explains by the keys in between', () => {
    const say = (q: Question<StepData>, id: string) =>
      gen.check(q, { kind: 'choice', id }).feedback.message;
    expect(say(asked('E4', 'F4', 'diatonic'), 'whole')).toBe(
      "It's a half step, not a whole step. E4–F4: no key between them, so it's a half step.",
    );
    expect(say(asked('C4', 'D4', 'whole'), 'half')).toContain('one key between them (C♯/D♭)');
    expect(say(asked('D4', 'F4', 'wider'), 'whole')).toContain('2 keys between them (D♯/E♭, E)');
    expect(say(asked('F4', 'F#4', 'chromatic', true), 'diatonic')).toContain('It keeps the letter');
    expect(say(asked('A4', 'Bb4', 'diatonic', true), 'diatonic')).toContain('neighbouring letters');
  });

  it('accepts either kind of half step in writing, unless it asked for one', () => {
    const half = asked('C4', 'Db4', 'diatonic');
    expect(write(half, 'C4', 'Db4').correct).toBe(true);
    expect(write(half, 'C4', 'C#4').correct).toBe(true);
    const diatonic = asked('C4', 'Db4', 'diatonic', true);
    expect(write(diatonic, 'C4', 'C#4').feedback.message).toBe(
      'Right key, wrong name: a diatonic half step goes to the next letter, so write D♭4, not C♯4.',
    );
    expect(write(asked('C4', 'C#4', 'chromatic', true), 'C4', 'Db4').feedback.message).toContain(
      'a chromatic half step keeps the letter',
    );
  });

  it('wants the next letter for a whole step', () => {
    const q = asked('E4', 'F#4', 'whole');
    expect(write(q, 'E4', 'F#4').correct).toBe(true);
    expect(write(q, 'E4', 'Gb4').feedback.message).toBe(
      'Right key, wrong name: a whole step goes to the next letter, so write F♯4, not G♭4.',
    );
    const short = write(q, 'E4', 'F4');
    expect(short.feedback.message).toBe('E4 to F4 is a half step. A whole step above E4 is F♯4.');
    expect(short.confusion).toEqual({
      topic: 'step',
      expected: 'a whole step',
      given: 'a half step',
    });
    expect(write(q, 'E4', 'D4').feedback.message).toMatch(/^D4 is below E4\./);
    expect(write(q, 'E4', 'Fb4').feedback.message).toContain('F♭4 is the same key as E4');
    expect(write(q, 'E4').feedback.message).toBe('Keep E4 and write one note after it: F♯4.');
    for (const notes of [['E4', 'F4'], ['E4', 'D4'], ['E4', 'Fb4'], ['E4'], ['D4', 'E4'], []])
      expect(write(q, ...notes).correct).toBe(false);
  });

  it("doesn't call it a step when the letters are wrong for one", () => {
    const wrote = (start: string, end: string, size: StepData['size'], note: string) => {
      const r = write(asked(start, end, size), start, note);
      expect(r.correct).toBe(false);
      return r;
    };
    const skipped = wrote('E4', 'F4', 'diatonic', 'Gb4');
    expect(skipped.feedback.message).toBe(
      'E4 to G♭4 is as far as a whole step, but it skips a letter. A half step above E4 is F4.',
    );
    // What's logged is still the distance.
    expect(skipped.confusion).toEqual({
      topic: 'step',
      expected: 'a half step',
      given: 'a whole step',
    });
    expect(wrote('B3', 'C4', 'diatonic', 'Db4').feedback.message).toBe(
      'B3 to D♭4 is as far as a whole step, but it skips a letter. A half step above B3 is C4.',
    );
    expect(wrote('C4', 'Db4', 'diatonic', 'C##4').feedback.message).toBe(
      'C4 to C𝄪4 is as far as a whole step, but it keeps the same letter. A half step above C4 is D♭4.',
    );
    expect(wrote('E4', 'F#4', 'whole', 'Gbb4').feedback.message).toMatch(
      /^E4 to G𝄫4 is as far as a half step, but it skips a letter\./,
    );
    // The right letters, and a chromatic half step, are still plain steps.
    expect(wrote('E4', 'F4', 'diatonic', 'F#4').feedback.message).toMatch(
      /^E4 to F♯4 is a whole step\./,
    );
    expect(wrote('C4', 'D4', 'whole', 'C#4').feedback.message).toMatch(
      /^C4 to C♯4 is a half step\./,
    );
  });

  it('says when a note that skips a letter is the same key as the start', () => {
    const same = write(asked('Db5', 'Eb5', 'whole'), 'Db5', 'B##4');
    expect(same.correct).toBe(false);
    expect(same.feedback.message).toBe(
      'B𝄪4 is the same key as D♭5. A whole step above D♭5 is E♭5.',
    );
    expect(same.confusion).toBeUndefined();
    expect(write(asked('A#2', 'B2', 'diatonic'), 'A#2', 'Cbb3').feedback.message).toBe(
      'C𝄫3 is the same key as A♯2. A half step above A♯2 is B2.',
    );
  });

  it('gives both ways to write a half step when either is accepted', () => {
    const r = write(asked('D4', 'D#4', 'chromatic'), 'D4', 'Fbb4');
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toBe(
      'Right key, wrong name: a half step keeps the letter or goes to the next one, so write D♯4, not F𝄫4.',
    );
  });

  it('counts only the keys when playing, in either order', () => {
    const q = asked('Bb4', 'Ab4', 'whole');
    expect(play(q, 'Ab4', 'Bb4').correct).toBe(true);
    expect(play(q, 'A4', 'Bb4').confusion?.given).toBe('a half step');
    // The right distance, but above.
    const above = play(q, 'Bb4', 'C5');
    expect(above.correct).toBe(false);
    expect(above.confusion).toBeUndefined();
    expect(play(q, 'C5', 'D5').feedback.message).toMatch(/^Start from B♭4/);
    expect(play(q, 'Bb4').feedback.message).toMatch(/^Play exactly two notes: you played 1/);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(asked('C4', 'D4', 'whole'), { kind: 'steps', steps: [] })).toThrow();
  });
});
