import { identifyChord } from '../../engine/chord';
import { splitGrandStaff } from '../../engine/notation';
import { formatPitchName, pitchToMidi, samePitchName } from '../../engine/pitch';
import { drillById } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { type ChordAnalysisData, chordAnalysisGenerator as gen } from './chordAnalysis';

const tiers = drillById('triads.analysis')?.tiers ?? [];
const many = (params: unknown, count = 300) =>
  Array.from({ length: count }, (_, seed) =>
    gen.generate(createRng(seed), gen.parse(params), 'read'),
  );
const ids = (q: Question<ChordAnalysisData>) =>
  q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];
const right = (q: Question<ChordAnalysisData>) => {
  const a = gen.solve(q);
  return a.kind === 'choice' ? a.id : '';
};
const say = (q: Question<ChordAnalysisData>, id: string) => gen.check(q, { kind: 'choice', id });
/** The share of questions a rule of thumb gets right. */
const share = (
  qs: Question<ChordAnalysisData>[],
  rule: (q: Question<ChordAnalysisData>) => boolean,
) => qs.filter(rule).length / qs.length;

describe('analyzing chords (ch. 6.4)', () => {
  it('spreads a triad with one note doubled over both staves', () => {
    expect(tiers).toHaveLength(3);
    for (const tier of tiers)
      for (const q of many(tier.params)) {
        const { voicing, chord } = q.data;
        const midis = voicing.map(pitchToMidi);
        expect(voicing).toHaveLength(4);
        expect([...midis].sort((a, b) => a - b)).toEqual(midis);
        expect((midis[3] ?? 0) - (midis[0] ?? 0)).toBeGreaterThan(12);
        expect(new Set(voicing.map(formatPitchName)).size).toBe(3);
        expect(identifyChord(voicing).map((c) => c.symbol)).toContain(chord.symbol);
        expect(say(q, right(q)).correct, q.id).toBe(true);
      }
  });

  it('draws the bass on the lower staff and something on the upper one, C♭ in the bass included', () => {
    for (const [t, tier] of tiers.entries()) {
      // C♭4 sounds below middle C but is written on the upper staff. Only level 3 has C♭, and seldom in the bass.
      const qs = many(tier.params, t === 2 ? 3000 : 300);
      if (t === 2)
        expect(
          qs.filter((q) => formatPitchName(q.data.chord.bass) === 'C♭').length,
        ).toBeGreaterThan(20);
      for (const { id, data } of qs) {
        const { treble, bass } = splitGrandStaff(data.voicing);
        expect(bass, id).toContainEqual(data.voicing[0]);
        expect(treble.length, id).toBeGreaterThan(0);
      }
    }
  });

  it("offers the chord's three notes as roots, or six symbols with three different roots", () => {
    for (const [t, tier] of tiers.entries())
      for (const q of many(tier.params)) {
        const options = ids(q);
        expect(new Set(options).size).toBe(t === 0 ? 3 : 6);
        expect(options).toContain(right(q));
        // The usual slip, naming the chord after its lowest note, is always there.
        const bass = formatPitchName(q.data.chord.bass);
        if (t === 0) expect(options).toContain(bass);
        else {
          expect(new Set(options.map((o) => /^[A-G][♯♭]?/.exec(o)?.[0])).size).toBe(3);
          expect(q.data.readings.some((r) => samePitchName(r.root, q.data.chord.bass))).toBe(true);
        }
      }
  });

  it("can't be answered without stacking the notes", () => {
    for (const tier of tiers) {
      const qs = many(tier.params, 1500);
      const isRoot = (name: string, q: Question<ChordAnalysisData>) =>
        name === formatPitchName(q.data.chord.root);
      const names = (q: Question<ChordAnalysisData>) => q.data.voicing.map(formatPitchName);
      expect(share(qs, (q) => isRoot(names(q)[0] ?? '', q))).toBeLessThan(0.4);
      expect(share(qs, (q) => isRoot(names(q)[3] ?? '', q))).toBeLessThan(0.45);
      // The doubled note.
      expect(
        share(qs, (q) => isRoot(names(q).find((n, i) => names(q).indexOf(n) !== i) ?? '', q)),
      ).toBeLessThan(0.45);
      // A symbol without a slash is right as often as root position comes up.
      expect(share(qs, (q) => !right(q).includes('/') && q.data.ask === 'symbol')).toBeLessThan(
        0.4,
      );
    }
  });

  it('names the slip and walks through the steps', () => {
    const q = many(tiers[1]?.params, 3000).find(
      (x) => x.data.chord.symbol === 'Dm/F' && ids(x).includes('D/F'),
    );
    if (!q) throw new Error('no such question');
    const steps =
      'Stacked in 3rds the notes are D–F–A, so the root is D. D–F–A is a minor triad: minor 3rd + major 3rd. The bass is F, the 3rd: Dm/F.';
    expect(say(q, 'Dm/F').feedback.message).toBe(`Yes. ${steps}`);
    expect(say(q, 'Fm')).toMatchObject({
      correct: false,
      confusion: { topic: 'chordRoot', expected: 'root', given: '3rd' },
      feedback: { message: `F is the 3rd, not the root: it's only the lowest note. ${steps}` },
    });
    expect(say(q, 'D/F')).toMatchObject({
      confusion: { topic: 'chordQuality', expected: 'minor', given: 'major' },
      feedback: { message: `The root is right, but the chord is minor, not major. ${steps}` },
    });
    const bass = many(tiers[1]?.params, 3000).find(
      (x) => x.data.chord.symbol === 'Dm/F' && ids(x).includes('Dm'),
    );
    if (!bass) throw new Error('no such question');
    expect(say(bass, 'Dm')).toMatchObject({
      confusion: { topic: 'inversion', expected: '1st inversion', given: 'root position' },
      feedback: {
        message: `The chord is right, but the lowest note is F, not D. ${steps}`,
        answer: { labels: ['Dm/F', 'stack'] },
      },
    });
  });

  it('narrows to two mixed-up qualities, but not for a wrong root', () => {
    const params = gen.parse(tiers[2]?.params);
    expect(
      gen.focus?.(params, { topic: 'chordQuality', expected: 'minor', given: 'diminished' })
        ?.qualities,
    ).toEqual(['min', 'dim']);
    expect(gen.focus?.(params, { topic: 'chordRoot', expected: 'root', given: '3rd' })).toBeNull();
  });
});
