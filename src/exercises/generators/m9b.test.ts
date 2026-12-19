// The M9b drills: jazz progressions, jazz scales and chord-scales, and ch. 32's sonorities.
import { describe, expect, it } from 'vitest';
import { fittingScales } from '../../engine/chordScale';
import { makeJazzChord, JAZZ_SUFFIXES } from '../../engine/jazz';
import { parsePitch, parsePitchName, pitchToMidi } from '../../engine/pitch';
import { scaleIntervals } from '../../engine/scale';
import { readPlaning, readStack } from '../../engine/sonority';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { chordScaleGenerator, type ChordScaleData } from './chordScale';
import { jazzProgressionGenerator } from './jazzProgression';
import { sonorityGenerator } from './sonority';

const pitches = (t: string) => t.split(' ').map(parsePitch);

describe.each(['jazz.progressions', 'jazz.scales', 'impressionism.sonorities'])('%s', (id) => {
  it('checks its own answers in every tier and mode, with each answer offered once', () => {
    const drill = DRILLS.find((d) => d.id === id);
    if (!drill) throw new Error('no drill');
    const gen = drill.generator;
    expect(drill.tiers.length).toBeGreaterThan(2);
    for (const tier of drill.tiers)
      for (const mode of drill.modes)
        for (let seed = 1; seed <= 120; seed++) {
          const q = gen.generate(createRng(seed), tier.params, mode);
          const a = gen.solve(q);
          const r = gen.check(q, a);
          expect(r.correct, q.id).toBe(true);
          expect(r.feedback.message).not.toMatch(/undefined|NaN/);
          if (a.kind !== 'choice' || q.input.kind !== 'choice') continue;
          const ids = q.input.options.map((o) => o.id);
          expect(new Set(ids).size, q.id).toBe(ids.length);
          expect(ids.length).toBeGreaterThan(2);
          expect(ids).toContain(a.id);
          const wrong = ids.find((x) => x !== a.id);
          if (wrong) expect(gen.check(q, { kind: 'choice', id: wrong }).confusion).toBeDefined();
        }
  }, 60_000);
});

describe('jazz progressions', () => {
  it('asks for tritone substitutes, with no other right answer offered', () => {
    const params = jazzProgressionGenerator.parse({
      progressions: ['ii-V-I', 'ii-subV-I'],
      substitutes: true,
    });
    const subs = Array.from({ length: 60 }, (_, i) =>
      jazzProgressionGenerator.generate(createRng(i + 1), params, 'read'),
    ).filter((q) => q.data.ask === 'substitute');
    expect(subs.length).toBeGreaterThan(15);
    const g = subs.find((q) => q.id === 'sub-G7');
    if (g)
      expect(
        jazzProgressionGenerator.check(g, { kind: 'choice', id: 'D♭7' }).feedback.message,
      ).toMatch(/B and F/);
  });
});

describe('chord-scales', () => {
  const ask = (
    d: Partial<ChordScaleData> & Pick<ChordScaleData, 'type' | 'notes'>,
    mode: 'write' | 'play' | 'read',
  ): Question<ChordScaleData> => {
    const q = chordScaleGenerator.generate(
      createRng(1),
      chordScaleGenerator.parse({ types: ['major', 'lydian'] }),
      mode,
    );
    return { ...q, data: { clef: 'treble', ...d } };
  };
  const lydDom = pitches('F4 G4 A4 B4 C5 D5 E♭5 F5');
  const write = (q: Question<ChordScaleData>, text: string) =>
    chordScaleGenerator.check(q, { kind: 'staff', columns: pitches(text).map((p) => [p]) });

  it('never offers a second scale that fits the chord', () => {
    const drill = DRILLS.find((d) => d.id === 'jazz.scales');
    const tier = drill?.tiers[3];
    if (!drill || !tier) throw new Error('no tier');
    for (let seed = 1; seed <= 300; seed++) {
      const q = drill.generator.generate(createRng(seed), tier.params, 'read');
      const d = q.data as ChordScaleData;
      const fits = fittingScales(makeJazzChord(d.notes[0] ?? parsePitchName('C'), d.chord ?? ''));
      if (q.input.kind !== 'choice') throw new Error('not a choice');
      expect(q.input.options.filter((o) => fits.some((f) => f === o.id)).length, q.id).toBe(1);
    }
  });

  it('has the same number of notes in every scale that fits a chord, so "play 8 notes" is fair', () => {
    for (const s of JAZZ_SUFFIXES) {
      const sizes = fittingScales(makeJazzChord(parsePitchName('C'), s)).map(
        (t) => scaleIntervals(t).length,
      );
      expect(new Set(sizes).size, s).toBeLessThanOrEqual(1);
    }
  });

  it('wants a mode spelled with one letter a note, and says what is wrong', () => {
    const q = ask({ type: 'lydianDominant', notes: lydDom }, 'write');
    expect(write(q, 'F4 G4 A4 B4 C5 D5 E♭5 F5').correct).toBe(true);
    expect(write(q, 'F4 G4 A4 C♭5 C5 D5 E♭5 F5').feedback.message).toMatch(/each letter once/);
    const lydian = write(q, 'F4 G4 A4 B4 C5 D5 E5 F5');
    expect(lydian.feedback.message).toMatch(
      /Note 7 should be E♭5, not E5.*What you gave is F Lydian/,
    );
    expect(lydian.confusion).toEqual({
      topic: 'chordScale',
      expected: 'Lydian-Dominant',
      given: 'Lydian',
    });
    expect(write(q, 'F4 G4').correct).toBe(false);
    expect(chordScaleGenerator.check(q, { kind: 'staff', columns: [] }).correct).toBe(false);
  });

  it('takes any spelling of a symmetric scale', () => {
    const q = ask({ type: 'wholeTone', notes: pitches('C4 D4 E4 F♯4 G♯4 B♭4 C5') }, 'write');
    expect(write(q, 'C4 D4 E4 G♭4 A♭4 B♭4 C5').correct).toBe(true);
  });

  it('takes any scale that fits the chord, and corrects towards the nearest', () => {
    const q = ask(
      { type: 'major', chord: 'Δ7', notes: pitches('C4 D4 E4 F4 G4 A4 B4 C5') },
      'write',
    );
    expect(write(q, 'C4 D4 E4 F♯4 G4 A4 B4 C5').correct).toBe(true);
    expect(write(q, 'C4 D4 E4 F4 G4 A4 B4 C5').correct).toBe(true);
    expect(write(q, 'C4 D4 E4 F♯4 G4 A4 B♭4 C5').feedback.message).toMatch(
      /Note 7 should be B4.*C Lydian/,
    );
  });

  it('checks played scales by key', () => {
    const q = ask({ type: 'lydianDominant', notes: lydDom }, 'play');
    const play = (p: string) =>
      chordScaleGenerator.check(q, {
        kind: 'steps',
        steps: pitches(p).map((x) => [pitchToMidi(x)]),
      });
    expect(play('F4 G4 A4 C♭5 C5 D5 D♯5 F5').correct).toBe(true);
    expect(play('F4 G4 A4 B♭4 C5 D5 E♭5 F5').feedback.message).toMatch(/Note 4 should be B4/);
  });

  it('refuses a chord no scale fits', () => {
    expect(() =>
      chordScaleGenerator.parse({ types: ['major', 'lydian'], chords: ['m13(♯11)'] }),
    ).toThrow(/no scale fits/);
  });
});

describe('sonorities', () => {
  it('gives each technique and stack an example that is only that', () => {
    const p = sonorityGenerator.parse({ ask: ['technique', 'stack'], maxKeyAccidentals: 5 });
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const { data: d } = sonorityGenerator.generate(createRng(seed), p, 'read');
      seen.add(d.id);
      if (d.ask === 'stack')
        expect(readStack(d.chords[0] ?? [])).toEqual({ kind: d.id, all: true });
      else expect(readPlaning(d.chords)).toBe(d.id === 'exact' || d.id === 'inKey' ? d.id : null);
      const midis = d.chords.flat().map(pitchToMidi);
      expect(Math.min(...midis)).toBeGreaterThanOrEqual(34);
      expect(Math.max(...midis)).toBeLessThanOrEqual(86);
    }
    expect(seen.size).toBe(8);
  });

  it('puts polychords among the stacks by ear, and narrows to a pair', () => {
    const p = sonorityGenerator.parse({ ask: ['polychord', 'stack'] });
    const q = sonorityGenerator.generate(createRng(3), p, 'hear');
    if (q.input.kind !== 'choice') throw new Error('not a choice');
    expect(q.input.options.map((o) => o.id)).toContain('polychord');
    const focus = sonorityGenerator.focus?.(p, {
      topic: 'sonority',
      expected: 'Quartal (4ths)',
      given: 'Polychord (two triads)',
    });
    expect(focus).toMatchObject({ ask: ['stack', 'polychord'], stacks: ['quartal'] });
  });
});
