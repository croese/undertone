import { describe, expect, it } from 'vitest';
import { makeJazzChord } from '../../engine/jazz';
import { parsePitch, parsePitchName, pitchToMidi } from '../../engine/pitch';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { explainJazz, jazzChordGenerator as gen, type JazzChordData } from './jazzChord';

const pitches = (text: string) => text.split(' ').map(parsePitch);

/** A write or play question about one chord. */
function ask(
  root: string,
  suffix: string,
  mode: 'write' | 'play' | 'read',
): Question<JazzChordData> {
  const params = gen.parse({ types: [suffix, suffix === '9' ? 'm9' : '9'] });
  const q = gen.generate(createRng(1), params, mode);
  return { ...q, data: { ...q.data, root: parsePitchName(root), suffix, clef: 'treble' } };
}
const write = (root: string, suffix: string, notes: string) =>
  gen.check(ask(root, suffix, 'write'), { kind: 'staff', columns: [pitches(notes)] });
const play = (root: string, suffix: string, notes: string) =>
  gen.check(ask(root, suffix, 'play'), { kind: 'notes', midis: pitches(notes).map(pitchToMidi) });

describe('jazz chords: the drill', () => {
  it('checks its own answers in every tier and mode, with every type asked and its answer offered once', () => {
    const drill = DRILLS.find((d) => d.id === 'jazz.chords');
    expect(drill?.tiers).toHaveLength(4);
    for (const tier of drill?.tiers ?? []) {
      const params = tier.params as ReturnType<typeof gen.parse>;
      for (const mode of gen.modes) {
        const seen = new Set<string>();
        for (let seed = 1; seed <= 150; seed++) {
          const q = gen.generate(createRng(seed), params, mode);
          const a = gen.solve(q);
          expect(gen.check(q, a).correct, q.id).toBe(true);
          seen.add(q.data.suffix);
          if (a.kind !== 'choice' || q.input.kind !== 'choice') continue;
          const ids = q.input.options.map((o) => o.id);
          expect(new Set(ids).size).toBe(ids.length);
          expect(ids).toContain(a.id);
          expect(ids.length).toBeLessThanOrEqual(6);
        }
        expect(seen).toEqual(new Set(params.types));
      }
    }
  }, 30_000);

  it('takes either usual spelling of an altered note, in any voicing over the root', () => {
    expect(write('C', '7(♯9)', 'C4 E4 G4 B♭4 E♭5').correct).toBe(true);
    expect(write('C', '7(♯9)', 'C4 E4 G4 B♭4 D♯5').correct).toBe(true);
    expect(write('E', '7(♯5)', 'E4 G♯4 C5 D5').correct).toBe(true);
    expect(write('E', '7(♯5)', 'E4 D5 G♯5 B♯5').correct).toBe(true);
  });

  it('says exactly what is wrong with written notes', () => {
    expect(write('C', '9', 'C4 E4 G4 B♭4').feedback.message).toMatch(/Missing: the 9th, D\./);
    expect(write('C', '9', 'C4 E4 G4 A♯4 D5').feedback.message).toMatch(
      /A♯ sounds right, but the minor 7th is written B♭\./,
    );
    expect(write('C', '9', 'E4 G4 B♭4 C5 D5').feedback.message).toMatch(
      /The root, C, should be the lowest/,
    );
    const named = write('C', '9', 'C4 E♭4 G4 B♭4 D5');
    expect(named.feedback.message).toMatch(/E♭ isn't in the chord.*That's Cm9\./);
    expect(named.confusion).toEqual({ topic: 'jazzChord', expected: '9', given: 'm9' });
    expect(write('C', '9', 'C4').correct).toBe(false);
    expect(gen.check(ask('C', '9', 'write'), { kind: 'staff', columns: [] }).correct).toBe(false);
  });

  it('checks played notes by key alone', () => {
    expect(play('C', '7(♯9)', 'C3 E4 B♭4 D♯5 G5').correct).toBe(true);
    expect(play('C', '7(♯9)', 'C3 E4 B♭4 D5 G5').correct).toBe(false);
    expect(play('C', '7(♯9)', 'E3 C4 B♭4 D♯5 G5').feedback.message).toMatch(/lowest/);
  });

  it('tells two symbols apart in the feedback', () => {
    const q = ask('C', '7(♯9)', 'read');
    expect(gen.check(q, { kind: 'choice', id: '7(♭9)' }).feedback.message).toMatch(
      /C7\(♯9\) has ♯9 where C7\(♭9\) has ♭9\./,
    );
    expect(gen.check(q, { kind: 'choice', id: '7(♯9,♯5)' }).feedback.message).toMatch(
      /has 5 where .* has ♯5/,
    );
  });

  it('explains each rule of the chapter', () => {
    const why = (s: string) => explainJazz(makeJazzChord({ letter: 'C', accidental: 0 }, s));
    expect(why('9sus')).toMatch(/4th where the 3rd/);
    expect(why('6/9')).toMatch(/not a 13/);
    expect(why('(add9)')).toMatch(/no 7th/);
    expect(why('9(♯11)')).toMatch(/not a ♭5/);
    expect(why('7(♯9,♯5)')).toMatch(/E♭, a ♭10, rather than D♯.*A♭ rather than G♯/);
    expect(why('Δ9')).toMatch(/7th major/);
  });

  it('refuses types that are not in the list', () => {
    expect(() => gen.parse({ types: ['9', '7alt'] })).toThrow(/31\.4/);
  });
});
