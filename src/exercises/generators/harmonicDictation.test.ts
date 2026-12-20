import drillJson from '../../content/drills/harmonic-dictation.json';
import { key } from '../../engine/key';
import {
  formatPitchName,
  parsePitch,
  type Pitch,
  pitchToMidi,
  staffStep,
} from '../../engine/pitch';
import { flowchartIssue, parseProgression } from '../../engine/progression';
import { checkVoiceLeading, type FourVoices, voiceLeadingErrors } from '../../engine/voiceLeading';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import {
  cadenceOf,
  DICTATION_CHORDS,
  dictationProgressions,
  type HarmonicDictationData,
  harmonicDictationGenerator as gen,
  NEXT,
} from './harmonicDictation';

const levels = drillJson.tiers.map((t) => gen.parse({ ...drillJson.params, ...t.params }));

const many = (level: number, count = 120) => {
  const rng = createRng(50 + level);
  const params = levels[level];
  if (!params) throw new Error('no such level');
  return Array.from({ length: count }, () => gen.generate(rng, params, 'hear'));
};

/** A question with a known progression, voiced simply. */
function ask(tonic: string, mode: 'major' | 'minor', numerals: string[], basses: string[]) {
  const k = key(tonic, mode);
  const data: HarmonicDictationData = {
    key: k,
    numerals,
    voicings: basses.map((b) => [parsePitch(b), ...['G3', 'C4', 'E4'].map((p) => parsePitch(p))]),
    cadence: 'authentic',
  };
  return { ...(many(0, 1)[0] as Question<HarmonicDictationData>), data };
}

const answer = (q: Question<HarmonicDictationData>, bass: string[], numerals: (string | null)[]) =>
  gen.check(q, { kind: 'bassNumerals', bass: bass.map(parsePitch), numerals });

describe('harmonic dictation: progressions', () => {
  it('only uses steps the flowchart accepts, with no tritone or augmented step in the bass', () => {
    for (const mode of ['major', 'minor'] as const) {
      const k = key(mode === 'major' ? 'C' : 'A', mode);
      const minor: Record<string, string> = {
        I: 'i', I6: 'i6', ii6: 'ii°6', IV: 'iv', IV6: 'iv6', V: 'V', V6: 'V6', V7: 'V7', vi: 'VI',
      }; // prettier-ignore
      for (const from of DICTATION_CHORDS)
        for (const to of NEXT[from]) {
          const pair = mode === 'major' ? [from, to] : [minor[from], minor[to]];
          if (pair.includes(undefined)) continue; // root-position ii° isn't used
          const parsed = parseProgression(pair.join(' '), k);
          if (!parsed.ok) throw new Error(parsed.error);
          const [a, b] = parsed.chords;
          if (!a || !b) throw new Error('two chords');
          expect(flowchartIssue(a.analysis, b.analysis), pair.join(' → ')).toBeNull();
          // A held bass under two chords only for IV–ii⁶, which isn't offered either.
          const [x, y] = [a.chord.bass, b.chord.bass].map((p) => pitchToMidi({ ...p, octave: 4 }));
          expect(x, pair.join(' → ')).not.toBe(y);
          expect(Math.abs((x ?? 0) - (y ?? 0)) % 12, pair.join(' → ')).not.toBe(6);
          if (Math.abs((x ?? 0) - (y ?? 0)) === 3)
            expect(Math.abs(a.chord.bass.letter.charCodeAt(0) - b.chord.bass.letter.charCodeAt(0)), pair.join(' → ')).not.toBe(1); // prettier-ignore
        }
    }
  });

  it('starts on I, ends with a cadence and has three different chords', () => {
    const all = dictationProgressions(['I', 'IV', 'V'], 4);
    expect(all.map((p) => p.join(' ')).sort()).toEqual(['I IV I V', 'I IV V I']);
    expect(dictationProgressions(['I', 'IV', 'V'], 5)).toContainEqual(['I', 'IV', 'I', 'V', 'I']);
    for (const p of dictationProgressions(DICTATION_CHORDS, 5)) {
      expect(p[0]).toBe('I');
      const [x, y] = p.slice(-2);
      expect(x && y && cadenceOf(x, y)).not.toBeNull();
      expect(new Set(p).size).toBeGreaterThanOrEqual(3);
    }
  });

  it('each level uses its own chords, and always something it adds', () => {
    const used = levels.map((_, i) => many(i).map((q) => q.data.numerals));
    expect(new Set(used[0]?.flat())).toEqual(new Set(['I', 'IV', 'V']));
    expect(new Set(used[1]?.flat())).toEqual(new Set(['I', 'ii', 'IV', 'V', 'vi']));
    for (const n of used[1] ?? []) expect(n.some((x) => x === 'ii' || x === 'vi')).toBe(true);
    expect(new Set(used[2]?.flat())).toEqual(new Set(DICTATION_CHORDS));
    for (const n of used[2] ?? []) expect(n.some((x) => x.endsWith('6'))).toBe(true);
    expect(new Set(used[3]?.flat())).toEqual(
      new Set(['i', 'i6', 'ii°6', 'iv', 'iv6', 'V', 'V6', 'V7', 'VI']),
    );
    used.forEach((level, i) => {
      const lengths = new Set(level.map((n) => n.length));
      expect(lengths, `level ${String(i + 1)}`).toEqual(new Set(i === 0 ? [5, 6] : [4, 5]));
    });
  });

  it('most questions end at home, and some do not', () => {
    for (const i of levels.keys()) {
      const home = many(i).filter((q) => /^i$/i.test(q.data.numerals.at(-1) ?? '')).length;
      expect(home).toBeGreaterThan(60);
      expect(home).toBeLessThan(105);
    }
  });

  it('is voiced without voice-leading errors, its bass on the numeral’s bass note', () => {
    for (const i of levels.keys())
      for (const q of many(i)) {
        const { key: k, numerals, voicings } = q.data;
        const parsed = parseProgression(numerals.join(' '), k);
        if (!parsed.ok) throw new Error(parsed.error);
        const chords = parsed.chords.map((c, j) => ({
          voices: voicings[j] as unknown as FourVoices,
          chord: c.chord,
          analysis: c.analysis,
        }));
        expect(voiceLeadingErrors(checkVoiceLeading(chords, k)), q.id).toEqual([]);
        parsed.chords.forEach((c, j) => {
          expect(formatPitchName(voicings[j]?.[0] as Pitch)).toBe(formatPitchName(c.chord.bass));
        });
      }
  });

  it('the bass never leaps a 7th, or more than an octave (PR 29 review)', () => {
    for (const i of levels.keys())
      for (const q of many(i, 1500)) {
        const steps = q.data.voicings.map((v) => staffStep(v[0] as Pitch));
        const leaps = steps.slice(1).map((s, j) => Math.abs(s - (steps[j] as number)));
        expect(Math.max(...leaps.map((l) => (l === 7 ? 0 : l))), q.id).toBeLessThan(6);
      }
  }, 30_000);

  it('offers the level’s numerals and gives the first chord', () => {
    const q = many(3, 1)[0];
    if (q?.input.kind !== 'bassNumerals') throw new Error('wrong input');
    expect(q.input.options.map((o) => o.label)).toEqual(
      ['i', 'i⁶', 'ii°⁶', 'iv', 'iv⁶', 'V', 'V⁶', 'V⁷', 'VI'], // prettier-ignore
    );
    expect(q.input.given).toEqual({ bass: q.data.voicings[0]?.[0], numeral: 'i' });
    expect(q.prompt.context).toHaveLength(4);
    expect(q.prompt.text).not.toContain('–');
  });

  it('rejects chords that make no progression', () => {
    expect(() => gen.parse({ chords: ['I', 'ii', 'vi'] })).toThrow(/No major progression/);
    expect(() => gen.parse({ chords: ['I', 'ii', 'viio'] })).toThrow();
    expect(() => gen.parse({ length: [5, 4] })).toThrow(/shortest/);
  });
});

describe('harmonic dictation: checking', () => {
  const q = ask('C', 'major', ['I', 'ii6', 'V', 'I'], ['C3', 'F3', 'G3', 'C3']);

  it('takes the bass in any octave', () => {
    const r = answer(q, ['C3', 'F2', 'G2', 'C2'], ['I', 'ii6', 'V', 'I']);
    expect(r.correct).toBe(true);
    expect(r.confusion).toBeUndefined();
    expect(r.feedback.message).toBe(
      'Yes: I – ii⁶ – V – I, over 1̂ 4̂ 5̂ 1̂ in the bass, ending with an authentic cadence (V–I).',
    );
    expect(r.feedback.answer.labels).toEqual(['I', 'ii⁶', 'V', 'I']);
  });

  it('a wrong numeral over the right bass: says what is different above it', () => {
    const r = answer(q, ['C3', 'F3', 'G3', 'C3'], ['I', 'IV', 'V', 'I']);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain(
      'Chord 2: the bass, F (4̂), is right, but it’s ii⁶, not IV: both have 4̂ in the bass, but ii⁶ has 2̂ above it where IV has 1̂.'.replace('’', "'"), // prettier-ignore
    );
    expect(r.feedback.given?.labels).toEqual(['I', 'IV ✗', 'V', 'I']);
    expect(r.feedback.given?.columns.map((c) => c.notes[0]?.mark)).toEqual(
      ['correct', 'correct', 'correct', 'correct'], // prettier-ignore
    );
    expect(r.confusion).toEqual({ topic: 'harmonicDictation', expected: 'ii⁶', given: 'IV' });
  });

  it('V and V⁷ differ by the 7th, whichever was right', () => {
    const v7 = ask('C', 'major', ['I', 'IV', 'V7', 'I'], ['C3', 'F3', 'G3', 'C3']);
    const bass = ['C3', 'F3', 'G3', 'C3'];
    expect(answer(v7, bass, ['I', 'IV', 'V', 'I']).feedback.message).toContain(
      'but V⁷ has 4̂ above it as well',
    );
    expect(answer(q, bass, ['I', 'ii6', 'V7', 'I']).feedback.message).toContain(
      'but V⁷ would have 4̂ above it as well',
    );
  });

  it('a numeral whose bass isn’t the one written', () => {
    const r = answer(q, ['C3', 'F3', 'G3', 'C3'], ['I', 'ii', 'V', 'I']);
    expect(r.feedback.message).toContain('not ii: ii has D (2̂) in the bass.');
  });

  it('a wrong bass under the right numeral, and both wrong', () => {
    const one = answer(q, ['C3', 'D3', 'G3', 'C3'], ['I', 'ii6', 'V', 'I']);
    expect(one.feedback.message).toContain(
      'Chord 2: ii⁶ is right, but the bass is F (4̂), not D (2̂).',
    );
    expect(one.feedback.given?.columns[1]?.notes[0]?.mark).toBe('wrong');
    expect(one.confusion).toEqual({ topic: 'bassLine', expected: '4̂', given: '2̂' });
    const both = answer(q, ['C3', 'D3', 'G3', 'C3'], ['I', 'ii', 'V', 'I']);
    expect(both.feedback.message).toContain(
      'Chord 2: it was ii⁶ over F (4̂); you wrote ii over D (2̂).',
    );
    expect(both.confusion?.topic).toBe('harmonicDictation');
  });

  it('names every wrong chord, and the ones left out', () => {
    const r = answer(q, ['C3', 'F3'], ['I', null, 'V', null]);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain(
      "Chord 2: F (4̂) is right; it had no numeral, and it's ii⁶.",
    );
    expect(r.feedback.message).toContain(
      "Chord 3: V is right, but it has no bass note; it's G (5̂).",
    );
    expect(r.feedback.message).toContain(
      "Chord 4: the bass is C (1̂); it had no numeral, and it's I.",
    );
    expect(r.feedback.given?.labels).toEqual(['I', '? ✗', 'V', '? ✗']);
    expect(r.confusion).toBeUndefined();
  });

  it('counts spelling: the leading tone in a minor key', () => {
    const m = ask('A', 'minor', ['i', 'V6', 'i', 'V'], ['A2', 'G#2', 'A2', 'E3']);
    const r = answer(m, ['A2', 'Ab2', 'A2', 'E3'], ['i', 'V6', 'i', 'V']);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain(
      "Chord 2: V⁶ is right, and A♭ sounds right, but in a minor it's written G♯.",
    );
    expect(answer(m, ['A2', 'G#2', 'A2', 'E3'], ['i', 'V6', 'i', 'V']).correct).toBe(true);
    const natural = answer(m, ['A2', 'G2', 'A2', 'E3'], ['i', 'V6', 'i', 'V']);
    expect(natural.feedback.message).toContain(
      'but the bass is G♯, not G: check the accidental, as V takes the raised 7̂.',
    );
    expect(natural.confusion).toBeUndefined();
  });

  it('refuses other kinds of answer', () => {
    expect(() => gen.check(q, { kind: 'choice', id: 'I' })).toThrow(/doesn't take choice/);
  });
});
