import { parsePitch, type Pitch, pitchToMidi } from '../../engine/pitch';
import { parseProgression, type ProgressionChord } from '../../engine/progression';
import {
  ALL_RULES,
  checkVoiceLeading,
  type FourVoices,
  RULES,
  TRIAD_RULES,
  voiceLeadingErrors,
} from '../../engine/voiceLeading';
import chromaticDrill from '../../content/drills/voice-leading-chromatic.json';
import errorsDrill from '../../content/drills/voice-leading-errors.json';
import seventhsDrill from '../../content/drills/voice-leading-sevenths.json';
import { createRng } from '../framework/rng';
import type { Answer, Mode, Question } from '../framework/types';
import { type VoiceLeadingData, voiceLeadingGenerator } from './voiceLeading';

const gen = voiceLeadingGenerator;
const many = (raw: Record<string, unknown>, mode: Mode, n = 40) => {
  const params = gen.parse(raw);
  const rng = createRng(26);
  return Array.from({ length: n }, () => gen.generate(rng, params, mode));
};
const one = (raw: Record<string, unknown>, mode: Mode) => {
  const [q] = many(raw, mode, 1);
  if (!q) throw new Error('no question');
  return q;
};
const satb = (columns: (Pitch | null)[][]): Answer => ({ kind: 'satb', columns });
const ps = (text: string) => text.split(' ').map(parsePitch);
const C_MAJOR_ONLY = { maxKeyAccidentals: 0 };

describe('realize a progression (write, play)', () => {
  it('asks for the numerals in four parts, with the bass given when asked', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'], givenBass: true }, 'write');
    expect(q.prompt.text).toBe(
      'In C major: I – IV – V – I. Write it in four parts above the bass given, without voice-leading errors.',
    );
    if (q.input.kind !== 'satb') throw new Error('not satb');
    expect(q.input.labels).toEqual(['I', 'IV', 'V', 'I']);
    expect(q.input.given.map((c) => c[0] && pitchToMidi(c[0]))).toEqual(
      q.data.voicing.map((c) => c[0] && pitchToMidi(c[0])),
    );
    expect(q.input.given.every((c) => c.slice(1).every((p) => p === null))).toBe(true);
  });

  it('accepts any voicing without errors, and names the style warnings', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'] }, 'write');
    // Another good voicing than the app's own.
    const mine = [ps('C3 G3 E4 C5'), ps('F3 F3 C4 A4'), ps('G2 D3 B3 G4'), ps('C3 C3 G3 E4')];
    expect(
      voiceLeadingErrors(
        checkVoiceLeading(
          mine.map((v) => ({ voices: v as unknown as [Pitch, Pitch, Pitch, Pitch] })),
          q.data.key,
        ),
      ),
    ).toEqual([]);
    const result = gen.check(q, satb(mine));
    expect(result.correct).toBe(true);
    expect(result.feedback.message).toMatch(/^Yes: I – IV – V – I with no voice-leading errors\./);
  });

  it('fails parallel 5ths and marks them', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'] }, 'write');
    const parallels = [ps('C3 G3 E4 C5'), ps('F3 C4 F4 A4'), ps('G3 D4 G4 B4'), ps('C3 G3 E4 C5')];
    const result = gen.check(q, satb(parallels));
    expect(result.correct).toBe(false);
    expect(result.feedback.message).toContain('Parallel 5ths');
    expect(result.confusion).toEqual({
      topic: 'partWriting',
      expected: 'No errors',
      given: expect.any(String) as string,
    });
    const marked = result.feedback.given?.columns.flatMap((c) =>
      c.notes.filter((n) => n.mark === 'wrong'),
    );
    expect(marked?.length).toBeGreaterThanOrEqual(2);
  });

  it('says which voice is missing and when the bass is wrong', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'] }, 'write');
    const cols: (Pitch | null)[][] = q.data.voicing.map((c) => [...c]);
    (cols[1] as (Pitch | null)[])[2] = null;
    expect(gen.check(q, satb(cols)).feedback.message).toContain('Chord 2 (IV) has no alto.');
    const inverted = q.data.voicing.map((c) => [...c]);
    (inverted[2] as Pitch[])[0] = parsePitch('B2');
    const r = gen.check(q, satb(inverted));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain('Chord 3 is V, so its bass is G, not B2.');
  });

  it('wants the key’s spelling when written, but not when played', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'] }, 'write');
    const cols = q.data.voicing.map((c) => [...c]);
    const v = cols[2] as Pitch[];
    const b = v.findIndex((p) => p.letter === 'B');
    v[b] = { letter: 'C', accidental: -1, octave: (v[b] as Pitch).octave + 1 };
    expect(gen.check(q, satb(cols)).correct).toBe(false);
    expect(gen.check(q, satb(cols)).feedback.message).toMatch(/C♭\d is spelled B\d in V/);
    const played = { ...q, mode: 'play' } as Question<VoiceLeadingData>;
    expect(gen.check(played, satb(cols)).correct).toBe(true);
  });
});

describe('find the error (read)', () => {
  it('plants exactly one broken rule, and offers it among four', () => {
    const raw = {
      progressions: ['I IV V I', 'I vi IV V I', 'i iv V i'],
      errors: ['parallelFifths', 'parallelOctaves', 'doubledLeadingTone', 'spacing', 'crossing'],
    };
    const seen = new Set<string>();
    for (const q of many(raw, 'read')) {
      const f = q.data.faulty;
      if (!f || q.input.kind !== 'choice') throw new Error('no error planted');
      seen.add(f.error);
      const ids = q.input.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(4);
      expect(ids).toContain(f.error);
      // The faulty version differs from the good one in one note only.
      const diffs = q.data.voicing.flatMap((c, i) =>
        c.flatMap((p, k) =>
          pitchToMidi(p) === pitchToMidi(f.voicing[i]?.[k] as Pitch) ? [] : [[i, k]],
        ),
      );
      expect(diffs).toEqual([[f.column, f.voice]]);
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  it('offers an error a warning resembles only when choices run short, or as the answer’s look-alike', () => {
    const raw = {
      progressions: [
        'I IV V I',
        'I ii6 V I',
        'I vi IV V I',
        'i iv V i',
        'I ii65 V7 I',
        'i iiø65 V7 i',
      ],
      rules: 'all',
      errors: [
        'parallelFifths',
        'parallelOctaves',
        'doubledLeadingTone',
        'spacing',
        'crossing',
        'seventh',
      ],
    };
    let warned = 0;
    for (const q of many(raw, 'read', 300)) {
      const f = q.data.faulty;
      if (!f || q.input.kind !== 'choice') throw new Error('no error planted');
      const chords = parseProgression(q.data.text, q.data.key);
      if (!chords.ok) throw new Error(chords.error);
      const warnings = checkVoiceLeading(
        f.voicing.map((v, i) => ({
          voices: v as unknown as FourVoices,
          chord: (chords.chords[i] as ProgressionChord).chord,
          analysis: (chords.chords[i] as ProgressionChord).analysis,
        })),
        q.data.key,
      ).filter((v) => v.severity === 'warning');
      const ids = q.input.options.map((o) => o.id);
      if (warnings.some((w) => w.rule === 'leadingToneInner')) {
        warned++;
        // An unresolved 7th's look-alike is always offered (review of M7b).
        if (f.error !== 'leadingTone' && f.error !== 'seventh')
          expect(ids).not.toContain('leadingTone');
      }
      if (warnings.some((w) => w.rule === 'overlap') && f.error !== 'crossing')
        expect(ids).not.toContain('crossing');
    }
    expect(warned).toBeGreaterThan(0);
  });

  it('never gives the answer away: its look-alike is always offered (review of M7b)', () => {
    const partner: Record<string, string> = {
      parallelFifths: 'parallelOctaves',
      parallelOctaves: 'parallelFifths',
      doubledLeadingTone: 'doubledSeventh',
      doubledSeventh: 'doubledLeadingTone',
      leadingTone: 'seventh',
      seventh: 'leadingTone',
    };
    const drills = [errorsDrill, seventhsDrill, chromaticDrill] as {
      tiers: { params: Record<string, unknown> }[];
    }[];
    let parallels = 0;
    for (const [d, drill] of drills.entries()) {
      for (const [t, tier] of drill.tiers.entries()) {
        const params = gen.parse(tier.params);
        const rng = createRng(1000 + 10 * d + t);
        for (let i = 0; i < 150; i++) {
          const q = gen.generate(rng, params, 'read');
          const f = q.data.faulty;
          if (!f || q.input.kind !== 'choice') throw new Error('no error planted');
          const ids = q.input.options.map((o) => o.id);
          expect(ids).toContain(f.error);
          expect(new Set(ids).size).toBe(ids.length);
          const look = partner[f.error];
          const rules: readonly string[] = params.rules === 'all' ? ALL_RULES : TRIAD_RULES;
          if (look && rules.includes(look))
            expect(ids, `${q.data.text}: ${f.error}`).toContain(look);
          if (f.error === 'parallelFifths' || f.error === 'parallelOctaves') parallels++;
        }
      }
    }
    expect(parallels).toBeGreaterThan(100);
    // 150 questions a level, voiced and checked: over the default 5 s on a busy CI runner.
  }, 30_000);

  it('explains a wrong pick and logs the confusion by rule name', () => {
    const q = one({ ...C_MAJOR_ONLY, progressions: ['I IV V I'] }, 'read');
    const f = q.data.faulty;
    if (!f || q.input.kind !== 'choice') throw new Error('no error planted');
    const wrong = q.input.options.find((o) => o.id !== f.error);
    if (!wrong) throw new Error('no wrong option');
    const r = gen.check(q, { kind: 'choice', id: wrong.id });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/^It's .*, not .* \(§26\.3\)\. /);
    expect(r.feedback.message).toContain('Fixed: the');
    expect(r.confusion).toEqual({
      topic: 'voiceLeadingError',
      expected: RULES[f.error].name,
      given: wrong.label,
    });
    if (!r.confusion) throw new Error('no confusion');
    expect(gen.focus?.(gen.parse({}), r.confusion)?.errors.sort()).toEqual(
      [f.error, wrong.id].sort(),
    );
  });
});

describe('hear the error', () => {
  it('plays the progression twice, once with parallels', () => {
    const order = new Set<boolean>();
    for (const q of many({ errors: ['spacing'] }, 'hear', 20)) {
      const f = q.data.faulty;
      if (!f) throw new Error('no error planted');
      expect(['parallelFifths', 'parallelOctaves']).toContain(f.error);
      const n = q.data.voicing.length;
      expect(q.prompt.audio).toHaveLength(2 * n + 1);
      expect(q.prompt.audio?.[n]).toEqual([]);
      order.add(q.data.faultyFirst ?? false);
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
      const other = gen.solve(q).kind === 'choice' && q.data.faultyFirst ? 'second' : 'first';
      expect(gen.check(q, { kind: 'choice', id: other }).correct).toBe(false);
    }
    expect(order.size).toBe(2);
  });
});

describe('params', () => {
  it('rejects a progression it cannot read', () => {
    expect(() => gen.parse({ progressions: ['I IV Q I'] })).toThrow(/Progression "I IV Q I"/);
  });
});

describe('chromatic chords in four parts (ch. 29, M7b)', () => {
  it('shows model answers with no warnings: no wide tenor–bass spacing, no doubled 5th (review of M7b)', () => {
    // 300 seeded questions a tier: before the fix 8, 27 and 20 had a "tenor and bass far apart" warning.
    for (const [t, tier] of chromaticDrill.tiers.entries()) {
      const params = gen.parse({ ...chromaticDrill.params, ...tier.params });
      const rng = createRng(500 + t);
      for (let i = 0; i < 300; i++) {
        const q = gen.generate(rng, params, 'write');
        const chords = parseProgression(q.data.text, q.data.key);
        if (!chords.ok) throw new Error(chords.error);
        const found = checkVoiceLeading(
          q.data.voicing.map((v, j) => ({
            voices: v as unknown as FourVoices,
            chord: (chords.chords[j] as ProgressionChord).chord,
            analysis: (chords.chords[j] as ProgressionChord).analysis,
          })),
          q.data.key,
        );
        expect(
          found.map((f) => f.message),
          q.data.text,
        ).toEqual([]);
      }
    }
  });

  it('voices them without errors, and can plant an unresolved chromatic note', () => {
    const progressions = ['i N6 V i', 'i It+6 V i', 'i Ger+6 i6/4 V i', 'I iv V I'];
    for (const q of many({ rules: 'all', progressions }, 'write', 20)) {
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
    const planted = many(
      { rules: 'all', progressions, errors: ['chromaticTendency'] },
      'read',
      20,
    ).map((q) => q.data.faulty?.error);
    expect(planted.every((e) => e === 'chromaticTendency')).toBe(true);
  });
});
