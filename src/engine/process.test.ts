import { describe, expect, it } from 'vitest';
import {
  phaseNotes,
  phaseSections,
  processStages,
  rotate,
  rotationsDiffer,
  secondPlayerAt,
  shiftText,
  stageNotes,
} from './process';

const PATTERN = [64, 67, 69, 71, 74];
const shape = (kind: Parameters<typeof processStages>[0], size: number, opts = {}) =>
  processStages(kind, size, opts).map((s) =>
    s.notes.map((n) => String(n.index + 1) + '-'.repeat(n.steps - 1)).join(''),
  );

it('stages of each process', () => {
  expect(shape('additive', 5)).toEqual(['1', '12', '123', '1234', '12345']);
  expect(shape('additive', 5, { from: 3 })).toEqual(['123', '1234', '12345']);
  expect(shape('subtractive', 4, { from: 2 })).toEqual(['1234', '123', '12']);
  expect(shape('lengthening', 2, { lengths: [1, 2, 4] })).toEqual(['12', '1-2-', '1---2---']);
  expect(shape('rotation', 4)).toEqual(['1234', '2341', '3412', '4123', '1234']);
});

it('plays each stage its number of times, with spans to follow', () => {
  const r = stageNotes(PATTERN, processStages('additive', 5, { from: 3 }), {
    repeats: 2,
    secondsPerStep: 0.5,
  });
  expect(r.notes).toHaveLength(2 * (3 + 4 + 5));
  expect(r.steps).toBe(24);
  expect(r.spans.map((s) => [s.start, s.end])).toEqual([
    [0, 6],
    [6, 14],
    [14, 24],
  ]);
  expect(r.notes.filter((n) => n.velocity === 104)).toHaveLength(6);
  expect(r.notes.at(-1)?.start).toBe(11.5);
  // Rests take their time and make no sound.
  const rests = stageNotes([60, null], processStages('rotation', 2), {
    repeats: 1,
    secondsPerStep: 1,
  });
  expect(rests.notes.map((n) => n.start)).toEqual([0, 3, 4]);
});

it('rotations', () => {
  expect(rotate([1, 2, 3, 4, 5], 2)).toEqual([3, 4, 5, 1, 2]);
  expect(rotate([1, 2, 3], -1)).toEqual([3, 1, 2]);
  expect(rotationsDiffer([1, 2, 1, 2])).toBe(false);
  expect(rotationsDiffer([1, 2, 1, 3])).toBe(true);
});

describe('phase shifting', () => {
  const at = (n: number) => Math.round(n * 1e6) / 1e6;

  it('goes all the way round, back to unison', () => {
    const s = phaseSections(5, { hold: 2, slide: 3 });
    expect(s.filter((x) => !x.moving).map((x) => x.shift)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(s.filter((x) => x.moving)).toHaveLength(5);
    expect(s.at(-1)?.end).toBe((6 * 2 + 5 * 3) * 5);
    expect(phaseSections(5, { hold: 2, slide: 0 })).toHaveLength(6);
  });

  it.each([0, 3])('every held section lines up at its own shift (slide %i)', (slide) => {
    const sections = phaseSections(5, { hold: 2, slide });
    const notes = phaseNotes(PATTERN, sections, {
      secondsPerStep: 1,
      voices: ['piano', 'lead'],
    });
    for (const s of sections.filter((x) => !x.moving)) {
      const heard = (voice: string) =>
        Array.from(
          { length: 5 },
          (_, i) => notes.find((n) => n.voice === voice && at(n.start) === s.start + i)?.midis[0],
        );
      expect(heard('piano')).toEqual(PATTERN);
      expect(heard('lead')).toEqual(rotate(PATTERN, s.shift));
    }
  });

  it('sliding, the second player never skips or repeats a note', () => {
    const sections = phaseSections(5, { hold: 2, slide: 3 });
    const lead = phaseNotes(PATTERN, sections, {
      secondsPerStep: 1,
      voices: ['piano', 'lead'],
    }).filter((n) => n.voice === 'lead');
    expect(lead.map((n) => n.midis[0])).toEqual(lead.map((_, i) => PATTERN[i % 5]));
    const gaps = lead.slice(1).map((n, i) => n.start - (lead[i]?.start ?? 0));
    expect(Math.max(...gaps)).toBeCloseTo(1);
    expect(Math.min(...gaps)).toBeCloseTo(15 / 16);
  });

  it('says where the second player is', () => {
    const [hold, slide] = phaseSections(4, { hold: 1, slide: 2 });
    if (!hold || !slide) throw new Error('no sections');
    expect(secondPlayerAt(hold, 4, 3)).toBe(3);
    expect(secondPlayerAt(slide, 4, 4)).toBe(0);
    expect(secondPlayerAt(slide, 4, 8)).toBeCloseTo(0.5);
    expect(secondPlayerAt(slide, 4, 12 - 1e-9)).toBeCloseTo(1);
    expect([0, 1, 3, 4].map((k) => shiftText(k, 4))).toEqual([
      'in unison',
      '1 step ahead',
      '3 steps ahead',
      'in unison',
    ]);
  });
});
