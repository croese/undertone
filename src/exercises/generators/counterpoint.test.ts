import { modeKey } from '../../engine/counterpoint';
import { signatureCount } from '../../engine/key';
import { parsePitch } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import { counterpointGenerator as g } from './counterpoint';

const params = (p: object = {}) => g.parse(p);

describe('counterpoint generator', () => {
  it('asks for a counterpoint against a c.f. and accepts a correct one, with its own notes marked', () => {
    const q = g.generate(createRng(3), params({ species: 2 }), 'write');
    expect(q.input.kind).toBe('counterpoint');
    expect(q.prompt.text).toMatch(/second-species .* counterpoint above it/);
    const result = g.check(q, g.solve(q));
    expect(result.correct).toBe(true);
    expect(result.feedback.answer.lines?.[0]?.notes.some((n) => n.mark === 'correct')).toBe(true);
    expect(result.feedback.timed?.notes.length).toBeGreaterThan(0);
  });

  it('marks the errors in a written counterpoint and logs the first rule broken', () => {
    const q = g.generate(createRng(4), params({ species: 1 }), 'write');
    const line = q.data.solution.map((p, i) => (i === 0 ? parsePitch('E5') : p));
    const result = g.check(q, { kind: 'counterpoint', line });
    expect(result.correct).toBe(false);
    expect(
      result.feedback.given?.lines?.find((l) => l.name === 'Counterpoint')?.notes[0]?.mark,
    ).toBe('wrong');
    expect(result.confusion).toMatchObject({ topic: 'counterpoint', expected: 'No errors' });
    // An unfinished line isn't right, and says what's left.
    const half = g.check(q, { kind: 'counterpoint', line: q.data.solution.slice(0, 3) });
    expect(half.correct).toBe(false);
    expect(half.feedback.message).toMatch(/notes are still to write/);
  });

  it('plants exactly the one error it asks about, with its look-alike among the choices', () => {
    for (let seed = 0; seed < 10; seed++) {
      const q = g.generate(
        createRng(seed),
        params({ species: 1, errors: ['cpParallel', 'cpDirect', 'cpLeap', 'cpDissonance'] }),
        'read',
      );
      const faulty = q.data.faulty;
      if (!faulty || q.input.kind !== 'choice') throw new Error('not a read question');
      const ids = q.input.options.map((o) => o.id);
      expect(ids).toContain(faulty.error);
      if (faulty.error === 'cpParallel') expect(ids).toContain('cpDirect');
      expect(q.prompt.staff?.lines).toHaveLength(2);
      expect(g.check(q, g.solve(q)).correct).toBe(true);
    }
  });

  it('writes fourth species above the c.f. whatever the position asked', () => {
    const q = g.generate(createRng(1), params({ species: 4, position: 'below' }), 'write');
    expect(q.prompt.text).toMatch(/above it/);
  });

  it('narrows to the confused pair of rules', () => {
    const p = params({ species: 2 });
    expect(
      g.focus?.(p, {
        topic: 'cpError',
        expected: 'Parallel 5ths or octaves',
        given: 'Direct 5th or octave',
      })?.errors,
    ).toEqual(['cpParallel', 'cpDirect']);
    expect(g.focus?.(p, { topic: 'counterpoint', expected: 'No errors', given: 'x' })).toBeNull();
    expect(() => g.parse({ cantusFirmi: ['nope'] })).toThrow(/Unknown cantus firmus/);
  });
});

describe('moving the cantus firmus', () => {
  it('keeps the mode, and the key signature within the limit', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const q = g.generate(createRng(seed), params({ species: 1, maxKeyAccidentals: 2 }), 'write');
      if (q.input.kind !== 'counterpoint') throw new Error('not a write question');
      const { cf, mode } = q.input.exercise;
      seen.add(`${q.data.cf}@${cf[0]?.letter ?? ''}`);
      // It still begins and ends on its final, in its mode, with the counterpoint correct.
      expect(cf[0]?.letter).toBe(mode.final.letter);
      expect(cf.at(-1)?.letter).toBe(mode.final.letter);
      expect(Math.abs(signatureCount(modeKey(mode)))).toBeLessThanOrEqual(2);
      expect(g.check(q, g.solve(q)).correct).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(8);
  }, 30_000);
});
