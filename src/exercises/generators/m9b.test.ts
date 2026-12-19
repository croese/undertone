// The M9b drills: jazz progressions, jazz scales and chord-scales, and ch. 32's sonorities.
import { describe, expect, it } from 'vitest';
import { fittingScales, usualScales } from '../../engine/chordScale';
import { makeJazzChord } from '../../engine/jazz';
import { parsePitch, parsePitchName, pitchClass, pitchToMidi } from '../../engine/pitch';
import { scale, type ScaleType } from '../../engine/scale';
import { identifyChord } from '../../engine/chord';
import { allKeys, formatKey } from '../../engine/key';
import { parallels } from '../../test/parallels';
import { readPlaning, readStack } from '../../engine/sonority';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { chordScaleGenerator, type ChordScaleData } from './chordScale';
import { jazzProgressionGenerator } from './jazzProgression';
import { functionalProgressions, sonorityGenerator } from './sonority';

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

  it('judges every chord of the drill against every offered scale by the lesson’s rules', () => {
    const tier = DRILLS.find((d) => d.id === 'jazz.scales')?.tiers[3];
    const { chords, types } = tier?.params as { chords: string[]; types: ScaleType[] };
    expect(chords.length * types.length).toBe(17 * 14);
    const C = parsePitchName('C');
    for (const suffix of chords) {
      const chord = makeJazzChord(C, suffix);
      const tones = chord.tones.map(pitchClass);
      const minor = tones.includes(3) && !tones.includes(4);
      const usual = usualScales(chord)[0];
      if (!usual) throw new Error(suffix);
      const top = { ...parsePitch('C5') };
      for (const type of types) {
        const notes = scale(C, type);
        const pcs = notes.map(pitchClass).sort((x, y) => x - y);
        const steps = pcs.map((p, i) => (pcs[i + 1] ?? 12) - p);
        const fits =
          tones.every((t) => pcs.includes(t)) &&
          steps.every((s, i) => s <= 2 && (s > 1 || steps[(i + 1) % steps.length] !== 1)) &&
          !(minor && pcs.includes(4));
        const data = { type: usual, chord: suffix, notes: [...scale(C, usual), top] };
        const up = [...notes, top];
        const written = chordScaleGenerator.check(ask(data, 'write'), {
          kind: 'staff',
          columns: up.map((p) => [p]),
        });
        const played = chordScaleGenerator.check(ask(data, 'play'), {
          kind: 'steps',
          steps: up.map((p) => [pitchToMidi(p)]),
        });
        expect([written.correct, played.correct], `${suffix} with ${type}`).toEqual([fits, fits]);
        expect(fittingScales(chord).includes(type), `${suffix} with ${type}`).toBe(fits);
      }
    }
  });

  it('ends a played scale on the top root, however many notes it has', () => {
    const p = chordScaleGenerator.parse({ types: ['major', 'lydian'], chords: ['7(♭5)'] });
    const q = chordScaleGenerator.generate(createRng(2), p, 'play');
    expect(q.input).toMatchObject({ kind: 'steps', steps: 9, until: q.data.notes.at(-1) });
    expect(q.prompt.text).not.toMatch(/\d+ notes/);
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

  it('writes functional progressions without parallel 5ths or octaves, in every key', () => {
    for (const k of allKeys('major'))
      for (const chords of functionalProgressions(k))
        expect(parallels(chords), formatKey(k)).toEqual([]);
  });

  it('never asks for a polychord that is one ordinary chord, and plays it like a stack', () => {
    const p = sonorityGenerator.parse({ ask: ['polychord', 'stack'], maxKeyAccidentals: 4 });
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 600; seed++) {
      const q = sonorityGenerator.generate(createRng(seed), p, 'hear');
      kinds.add(q.data.ask);
      const midis = (q.data.chords[0] ?? []).map(pitchToMidi);
      const half = midis.length / 2;
      expect(q.prompt.audio).toEqual([midis, midis.slice(0, half), midis.slice(half), midis]);
      if (q.data.ask === 'polychord')
        expect(identifyChord([...midis]), q.data.polychord).toEqual([]);
    }
    expect(kinds.size).toBe(2);
    expect(identifyChord([48, 51, 55, 63, 67, 70])[0]?.symbol).toBe('Cm7');
  });
});
