import type { Embellishment } from '../../engine/embellishment';
import { midiToPitchCandidates, pitchToMidi } from '../../engine/pitch';
import { checkVoiceLeading, type FourVoices, voiceLeadingErrors } from '../../engine/voiceLeading';
import { createRng } from '../framework/rng';
import type { Answer, Mode } from '../framework/types';
import { chordsOf } from './voiceLeading';
import nctsDrill from '../../content/drills/voice-leading-ncts.json';
import { embellishGenerator } from './embellish';

const gen = embellishGenerator;
const drill = nctsDrill as { tiers: { params: Record<string, unknown> }[] };
const many = (raw: Record<string, unknown>, mode: Mode, n = 40, seed = 28) => {
  const params = gen.parse(raw);
  const rng = createRng(seed);
  return Array.from({ length: n }, () => gen.generate(rng, params, mode));
};
const one = (raw: Record<string, unknown>, mode: Mode) => {
  const [q] = many(raw, mode, 1);
  if (!q) throw new Error('no question');
  return q;
};
const C_MAJOR = { maxKeyAccidentals: 0, progressions: ['I IV V I'] };

describe('embellish (write: pick and place)', () => {
  it('gives every note, locks them, and offers the NCT menu', () => {
    const q = one({ ...C_MAJOR, count: 2, kinds: ['suspension'] }, 'write');
    expect(q.prompt.text).toBe(
      'In C major: I – IV – V – I. Add 2 non-chord tones, including a suspension, without voice-leading errors. Select a note, then choose one for it.',
    );
    if (q.input.kind !== 'satb') throw new Error('not satb');
    expect(q.input.notesLocked).toBe(true);
    expect(q.input.offerNcts).toBe(true);
    expect(q.input.given.flat().every((p) => p !== null)).toBe(true);
  });

  it('accepts its own solution, which has the count and kinds asked for and no errors', () => {
    for (const q of many({ count: 3, kinds: ['passing', 'suspension'] }, 'write', 30)) {
      const d = q.data;
      const chords = chordsOf(d.text, d.key);
      const voiced = d.voicing.map((v, i) => ({
        voices: v as unknown as FourVoices,
        chord: chords[i]?.chord,
        analysis: chords[i]?.analysis,
        ncts: d.solution[i] ?? [],
      }));
      expect(voiceLeadingErrors(checkVoiceLeading(voiced, d.key))).toEqual([]);
      expect(d.solution.flat().filter((e) => e).length).toBeGreaterThanOrEqual(3);
      const result = gen.check(q, gen.solve(q));
      expect(result.correct, result.feedback.message).toBe(true);
      expect(result.feedback.message).toMatch(/suspension/);
      expect(result.feedback.timed?.notes.length).toBeGreaterThan(16);
    }
  });

  it('fails too few NCTs, a missing kind, and an NCT that makes parallels', () => {
    const q = one({ ...C_MAJOR, count: 2, kinds: ['suspension'] }, 'write');
    const none: Answer = { kind: 'satb', columns: q.data.voicing, ncts: [] };
    const empty = gen.check(q, none);
    expect(empty.correct).toBe(false);
    expect(empty.feedback.message).toMatch(/You added 0 non-chord tones; 2 were asked for\./);
    expect(empty.feedback.message).toMatch(/There's no suspension\./);
    expect(empty.confusion?.topic).toBe('nctPlacement');

    // An NCT that makes parallels: try each step above or below each note, after the beat.
    const d = q.data;
    const chords = chordsOf(d.text, d.key);
    let ncts: (Embellishment | null)[][] | null = null;
    for (let i = 0; i < d.voicing.length - 1 && !ncts; i++) {
      for (let k = 0; k < 4 && !ncts; k++) {
        const here = d.voicing[i]?.[k];
        if (!here) continue;
        for (const delta of [1, 2, -1, -2]) {
          const pitch = midiToPitchCandidates(pitchToMidi(here) + delta)[0];
          if (!pitch) continue;
          const tryNcts = d.voicing.map((_, j) =>
            [0, 1, 2, 3].map((v) => (j === i && v === k ? { pitch, onBeat: false } : null)),
          );
          const voiced = d.voicing.map((v, j) => ({
            voices: v as unknown as FourVoices,
            chord: chords[j]?.chord,
            analysis: chords[j]?.analysis,
            ncts: tryNcts[j] ?? [],
          }));
          const rules = voiceLeadingErrors(checkVoiceLeading(voiced, d.key)).map((x) => x.rule);
          if (rules.length === 1 && rules[0] === 'parallelFifths') {
            ncts = tryNcts;
            break;
          }
        }
      }
    }
    if (!ncts) throw new Error('no NCT makes parallel 5ths here');
    const result = gen.check(q, { kind: 'satb', columns: q.data.voicing, ncts });
    expect(result.correct).toBe(false);
    expect(result.feedback.message).toMatch(/A non-chord tone makes parallel 5ths/);
    expect(result.feedback.given).toBeDefined();
  });
});

describe('find the NCT error (read)', () => {
  it('plants one NCT that breaks exactly one rule, and offers the four NCT errors', () => {
    const seen = new Set<string>();
    for (const q of many({}, 'read', 60)) {
      const d = q.data;
      const faulty = d.faulty;
      if (!faulty) throw new Error('no fault');
      seen.add(faulty.error);
      const chords = chordsOf(d.text, d.key);
      const voiced = d.voicing.map((v, i) => ({
        voices: v as unknown as FourVoices,
        chord: chords[i]?.chord,
        analysis: chords[i]?.analysis,
        ncts: faulty.ncts[i] ?? [],
      }));
      const rules = new Set(
        voiceLeadingErrors(checkVoiceLeading(voiced, d.key)).map((v) => v.rule),
      );
      expect([...rules]).toEqual([faulty.error]);
      if (q.input.kind !== 'choice') throw new Error('not choice');
      expect(q.input.options.map((o) => o.id).sort()).toEqual(
        ['nctClash', 'nonChordTone', 'parallelFifths', 'parallelOctaves'].sort(),
      );
      expect(q.prompt.timed?.notes.length).toBeGreaterThan(0);
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
    expect([...seen].sort()).toEqual(
      ['nctClash', 'nonChordTone', 'parallelFifths', 'parallelOctaves'].sort(),
    );
  });

  it('plants "not a non-chord tone" mid-passage, not where a note has nothing on one side', () => {
    // Review of M7b: at the edges almost any note is no kind of NCT, which gives the answer away.
    let edge = 0;
    let all = 0;
    for (const tier of [0, 1, 2]) {
      const raw = drill.tiers[tier]?.params ?? {};
      for (const q of many({ ...raw, errors: ['nonChordTone'] }, 'read', 40, 100 + tier)) {
        const faulty = q.data.faulty;
        if (!faulty) throw new Error('no fault');
        const last = q.data.voicing.length - 1;
        const nct = faulty.ncts[faulty.column]?.[faulty.voice];
        // Never an on-beat NCT on the first chord, nor an after-beat one on the last.
        expect(nct && (nct.onBeat ? faulty.column > 0 : faulty.column < last)).toBe(true);
        all++;
        if (faulty.column === 0 || faulty.column === last) edge++;
      }
    }
    expect(edge / all).toBeLessThan(0.1);
  });

  it('explains a wrong choice and logs it for a targeted drill', () => {
    const q = many({ errors: ['parallelFifths'] }, 'read', 1)[0];
    if (!q) throw new Error('none');
    const result = gen.check(q, { kind: 'choice', id: 'nctClash' });
    expect(result.correct).toBe(false);
    expect(result.feedback.message).toMatch(
      /^It's parallel 5ths, not clashing non-chord tones \(§26\.3\)\./,
    );
    expect(result.confusion).toEqual({
      topic: 'nctError',
      expected: 'Parallel 5ths',
      given: 'Clashing non-chord tones',
    });
    const narrowed = gen.focus?.(
      gen.parse({}),
      result.confusion as NonNullable<typeof result.confusion>,
    );
    expect(narrowed).toMatchObject({ errors: ['parallelFifths', 'nctClash'] });
  });
});
