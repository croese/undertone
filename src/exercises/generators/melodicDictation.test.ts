import { describe, expect, it } from 'vitest';
import { key } from '../../engine/key';
import { formatPitch, parsePitch, pitchToMidi } from '../../engine/pitch';
import { parseRhythm } from '../../engine/rhythm';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import {
  type MelodicDictationData,
  melodicDictationGenerator,
  pitchAtStep,
} from './melodicDictation';

const gen = melodicDictationGenerator;
const many = (raw: Record<string, unknown>, mode: 'hear' | 'play', n = 150) => {
  const params = gen.parse(raw);
  const rng = createRng(4);
  return Array.from({ length: n }, () => gen.generate(rng, params, mode));
};
const midis = (q: Question<MelodicDictationData>) => q.data.pitches.map(pitchToMidi);

describe('melodic dictation (M6b)', () => {
  it('places steps from the tonic on the treble staff, raising 7̂ in minor', () => {
    expect(formatPitch(pitchAtStep(key('C', 'major'), 0))).toBe('C5');
    expect(formatPitch(pitchAtStep(key('C', 'major'), -3))).toBe('G4');
    expect(formatPitch(pitchAtStep(key('A', 'minor'), -1, true))).toBe('G♯4');
    expect(formatPitch(pitchAtStep(key('D', 'major'), -3))).toBe('A4');
    expect(formatPitch(pitchAtStep(key('B♭', 'major'), 2))).toBe('D5');
  });

  it('writes 4–5 notes by step in major, ending by step on 1̂, 3̂ or 5̂', () => {
    for (const q of many({}, 'hear')) {
      const s = q.data.steps;
      expect(q.data.key.mode).toBe('major');
      expect(s.length).toBeGreaterThanOrEqual(4);
      expect(s.length).toBeLessThanOrEqual(5);
      for (let i = 1; i < s.length; i++) {
        expect(Math.abs((s[i] as number) - (s[i - 1] as number))).toBeLessThanOrEqual(1);
      }
      expect([0, 2, 4]).toContain((((s.at(-1) as number) % 7) + 7) % 7);
      expect(q.input).toMatchObject({ kind: 'staff', given: [[q.data.pitches[0]]] });
      expect(q.prompt.context).toBeDefined();
    }
    const endings = many({}, 'hear').map((q) => (q.data.steps.at(-1) as number) % 7);
    expect(endings.filter((e) => e === 0).length).toBeGreaterThan(endings.length / 2);
  });

  it('fills in leaps, and never leaps a tritone or steps an augmented 2nd', () => {
    const qs = many({ leaps: true, keyModes: ['major', 'minor'] }, 'hear', 300);
    expect(qs.some((q) => q.data.key.mode === 'minor')).toBe(true);
    for (const q of qs) {
      const s = q.data.steps;
      const m = midis(q);
      for (let i = 1; i < s.length; i++) {
        const move = (s[i] as number) - (s[i - 1] as number);
        if (Math.abs(move) >= 2 && i + 1 < s.length) {
          expect(Math.sign((s[i + 1] as number) - (s[i] as number))).toBe(-Math.sign(move));
        }
        const semis = Math.abs((m[i] as number) - (m[i - 1] as number));
        expect(semis).not.toBe(6);
        if (Math.abs(move) === 1) expect(semis).toBeLessThanOrEqual(2);
      }
    }
    expect(
      qs.some((q) =>
        q.data.steps.some((x, i) => i > 0 && Math.abs(x - (q.data.steps[i - 1] as number)) >= 2),
      ),
    ).toBe(true);
  });

  it('with rhythm, gives one note per event and the first note and its rhythm', () => {
    const qs = many({ rhythm: { signatures: ['3/4', '4/4'], level: 2, bars: 2 } }, 'hear', 60);
    for (const q of qs) {
      const r = q.data.rhythm ?? [];
      expect(r.length).toBe(q.data.pitches.length);
      expect(r.length).toBeGreaterThanOrEqual(4);
      expect(r.some((e) => e.rest || e.tie)).toBe(false);
      expect(q.input).toMatchObject({ kind: 'melody', bars: 2, given: [q.data.pitches[0]] });
      expect(q.prompt.timed?.notes[0]?.midis.length).toBeGreaterThan(1); // the cadence first
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
  });

  it('marks a wrong pitch and names the degrees', () => {
    const q = many({}, 'hear', 1)[0] as Question<MelodicDictationData>;
    const columns = q.data.pitches.map((p) => [p]);
    const wrong = {
      ...q.data.pitches[1],
      letter: q.data.pitches[1]?.letter === 'C' ? 'D' : 'C',
    } as const;
    columns[1] = [parsePitch(formatPitch(wrong as never))];
    const r = gen.check(q, { kind: 'staff', columns });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/The 2nd note should be/);
    expect(r.feedback.given?.columns[1]?.notes[0]?.mark).toBe('wrong');
  });

  it('marks a wrong onset and a wrong pitch in a written melody', () => {
    const q = many(
      { rhythm: { signatures: ['4/4'] } },
      'hear',
      1,
    )[0] as Question<MelodicDictationData>;
    const n = q.data.pitches.length;
    const events = parseRhythm('q q q q');
    const columns = Array.from({ length: 4 }, (_, i) => [
      q.data.pitches[Math.min(i, n - 1)] ?? q.data.pitches[0],
    ]);
    const r = gen.check(q, { kind: 'melody', columns: columns as never, events });
    if (JSON.stringify(events) !== JSON.stringify(q.data.rhythm)) {
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toMatch(/rhythm doesn’t match|should be/);
    }
  });

  it('plays back in any octave, but checks every note', () => {
    for (const q of many({}, 'play', 20)) {
      expect(q.input.kind).toBe('steps');
      const up = midis(q).map((m) => [m + 12]);
      expect(gen.check(q, { kind: 'steps', steps: up }).correct).toBe(true);
      const off = midis(q).map((m, i) => [i === 2 ? m + 1 : m]);
      const r = gen.check(q, { kind: 'steps', steps: off });
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toMatch(/The 3rd note is/);
    }
  });
});
