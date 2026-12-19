import { describe, expect, it } from 'vitest';
import { keyFromSignature } from '../../engine/key';
import { voiceJazz } from '../../engine/jazzVoicing';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { JAZZ_PROGRESSIONS, type JazzProgression, progressionChords } from '../jazzProgressions';
import { type JazzVoicingData, jazzVoicingGenerator as gen } from './jazzVoicing';

const params = gen.parse({});
const columns = (text: string) => text.split(' | ').map((c) => c.split(' ').map(parsePitch));

/** "ii–V–I in C: write the guide tones", from F and C over D. */
function inC(mode: 'write' | 'play'): Question<JazzVoicingData> {
  const chords = progressionChords('ii-V-I', keyFromSignature(0, 'major'));
  const q = gen.generate(createRng(1), params, mode);
  return { ...q, data: { chords, voiced: voiceJazz(chords, 'guide', '3rd') ?? [] } };
}
const write = (text: string) => gen.check(inC('write'), { kind: 'staff', columns: columns(text) });

describe('guide tones and voicings: the drill', () => {
  it('checks its own answers in every tier and mode, and asks every answer', () => {
    const drill = DRILLS.find((d) => d.id === 'jazz.voicings');
    for (const tier of drill?.tiers ?? [])
      for (const mode of gen.modes) {
        const seen = new Set<string>();
        for (let seed = 1; seed <= 80; seed++) {
          const q = gen.generate(createRng(seed), tier.params as typeof params, mode);
          const a = gen.solve(q);
          expect(gen.check(q, a).correct, q.id).toBe(true);
          if (a.kind === 'choice') seen.add(a.id);
        }
        if (mode === 'read') expect(seen.size).toBe(4);
        if (mode === 'hear') expect(seen.size).toBe(2);
      }
  }, 30_000);

  it('gives the roots and the first chord, and nothing else', () => {
    const q = gen.generate(createRng(3), params, 'write');
    if (q.input.kind !== 'staff') throw new Error('not a staff');
    expect(q.input.given.map((c) => c.length)).toEqual([3, 1, 1]);
  });

  it('accepts guide tones that step or stay, and explains a leap, a wrong note and a missing one', () => {
    expect(write('D3 F4 C5 | G3 F4 B4 | C3 E4 B4').correct).toBe(true);
    expect(write('D3 F4 C5 | G3 B4 F5 | C3 E4 B4').feedback.message).toMatch(/leaps to/);
    expect(write('D3 F4 C5 | G3 F4 C5 | C3 E4 B4').feedback.message).toMatch(
      /G7: C isn't its root, 3rd or 7th\. G7: missing the major 3rd, B\./,
    );
    expect(write('D3 F4 C5 | G3 F4 C♭5 | C3 E4 B4').feedback.message).toMatch(/write B, not C♭/);
    expect(write('D3 F4 C5 | G4 F4 B4 | C3 E4 B4').feedback.message).toMatch(
      /root should be the lowest/,
    );
    expect(write('D3 F4 C5').correct).toBe(false);
  });

  it('checks played chords the same way, by key', () => {
    const played = (text: string) =>
      gen.check(inC('play'), {
        kind: 'steps',
        steps: columns(text).map((c) => c.map(pitchToMidi)),
      });
    expect(played('D3 F4 C5 | G3 F4 B4 | C3 E4 B4').correct).toBe(true);
    expect(played('D3 F4 C5 | G3 F4 A4 | C3 E4 B4').correct).toBe(false);
  });

  it('voices every progression in every key and style, five notes with extensions', () => {
    for (const id of Object.keys(JAZZ_PROGRESSIONS) as JazzProgression[])
      for (let n = -7; n <= 7; n++) {
        const k = keyFromSignature(n, JAZZ_PROGRESSIONS[id].mode);
        for (const style of ['spread', 'close'] as const) {
          const voiced = voiceJazz(progressionChords(id, k, true), style);
          expect(voiced).toHaveLength(JAZZ_PROGRESSIONS[id].chords.length);
          for (const v of voiced ?? []) expect(v.notes).toHaveLength(5);
        }
      }
  });

  it('refuses a chord type with no guide tones', () => {
    expect(() => gen.parse({ types: ['(add9)'] })).toThrow(/no 3rd and 7th/);
  });
});
