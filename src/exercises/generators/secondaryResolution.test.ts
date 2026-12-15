import { formatKey } from '../../engine/key';
import { formatPitch, type Pitch, pitchToMidi, samePitchName, staffStep } from '../../engine/pitch';
import { dominantTendency, parallelPerfects } from '../../engine/voicing';
import { createRng } from '../framework/rng';
import { secondaryGenerator } from './secondary';

/**
 * The resolution heard and shown with every secondary-chord question keeps the tendency tones' rules
 * (book ch. 17–18): the leading tone is never doubled and rises by step in the bass or soprano; the 7th
 * falls by step. No parallel 5ths or octaves either.
 */
describe('secondary chord resolutions', () => {
  const params = secondaryGenerator.parse({
    keyModes: ['major', 'minor'],
    maxKeyAccidentals: 7,
    types: ['V', 'V7', 'vii°', 'vii°7', 'viiø7'],
    maxInversion: 3,
    clefs: ['treble'],
  });
  const rng = createRng(17);
  const questions = Array.from({ length: 600 }, (_, i) =>
    secondaryGenerator.generate(rng, params, i % 4 === 0 ? 'hear' : 'read'),
  );
  const show = (v: readonly Pitch[][]) => v.map((c) => c.map(formatPitch).join(' ')).join(' → ');

  it.each([
    'doubled leading tone',
    'unresolved 7th',
    'unresolved outer leading tone',
    'parallels',
    'd5 over a leading-tone bass becoming a P5',
  ])('has no %s', (rule) => {
    const bad: string[] = [];
    for (const q of questions) {
      const [from = [], to = []] = q.data.resolution;
      const { leadingTone, seventh } = dominantTendency(q.data.chord);
      const moves = from.map((p, i) => pitchToMidi(to[i] as Pitch) - pitchToMidi(p));
      const is = (name: typeof leadingTone) => (p: Pitch) =>
        name !== undefined && samePitchName(p, name);
      let broken = false;
      if (rule === 'doubled leading tone') broken = from.filter(is(leadingTone)).length > 1;
      if (rule === 'unresolved 7th')
        broken = from.some((p, i) => is(seventh)(p) && ![-1, -2].includes(moves[i] ?? 0));
      if (rule === 'unresolved outer leading tone')
        broken = [0, from.length - 1].some(
          (i) => is(leadingTone)(from[i] as Pitch) && ![1, 2].includes(moves[i] ?? 0),
        );
      // With the leading tone in the bass, a voice a d5 above it (the 5th of vii°) falls by step.
      if (rule === 'd5 over a leading-tone bass becoming a P5') {
        const bass = from[0] as Pitch;
        broken =
          is(leadingTone)(bass) &&
          from.some((p, i) => {
            const d5 =
              i > 0 &&
              (((staffStep(p) - staffStep(bass)) % 7) + 7) % 7 === 4 &&
              (((pitchToMidi(p) - pitchToMidi(bass)) % 12) + 12) % 12 === 6;
            return d5 && ![-1, -2].includes(moves[i] ?? 0);
          });
      }
      if (rule === 'parallels')
        broken = parallelPerfects(from.map(pitchToMidi), to.map(pitchToMidi)) > 0;
      if (broken) bad.push(`${formatKey(q.data.key)} ${q.data.analysis.text}: ${show([from, to])}`);
    }
    expect(bad).toEqual([]);
  });

  it('resolves a ⁴₂ chord with its bass falling by step (x⁶ after V⁴₂, x⁶₄ after vii°⁴₂)', () => {
    const v42 = questions.filter((q) => q.data.chord.inversion === 3);
    expect(v42.length).toBeGreaterThan(10);
    for (const q of v42) {
      const [from = [], to = []] = q.data.resolution;
      expect(pitchToMidi(to[0] as Pitch) - pitchToMidi(from[0] as Pitch)).toBeLessThan(0);
      expect(pitchToMidi(to[0] as Pitch) - pitchToMidi(from[0] as Pitch)).toBeGreaterThanOrEqual(
        -2,
      );
    }
  });

  it('resolves vii°⁶₅/x and viiø⁶₅/x to x⁶: the bass rises by step, the 3rd of x not doubled', () => {
    const l65 = questions.filter(
      (q) =>
        q.data.type !== 'vii°' && q.data.type.startsWith('vii') && q.data.chord.inversion === 1,
    );
    expect(l65.filter((q) => q.data.type === 'vii°7').length).toBeGreaterThan(5);
    for (const q of l65) {
      const [from = [], to = []] = q.data.resolution;
      const name = `${formatKey(q.data.key)} ${q.data.analysis.text}: ${show([from, to])}`;
      const rise = pitchToMidi(to[0] as Pitch) - pitchToMidi(from[0] as Pitch);
      expect([1, 2], name).toContain(rise);
      const third = to[0] as Pitch; // x⁶: its 3rd is in the bass
      expect(to.filter((p) => samePitchName(p, third)).length, name).toBe(1);
    }
  });

  it('lets the 5th of a root-position vii° fall when the leading tone is in the bass', () => {
    const triads = questions.filter((q) => q.data.type === 'vii°' && q.data.chord.inversion === 0);
    expect(triads.length).toBeGreaterThan(10);
    for (const q of triads) {
      const [from = [], to = []] = q.data.resolution;
      const fifth = q.data.chord.tones[2] as Pitch;
      from.forEach((p, i) => {
        if (i > 0 && samePitchName(p, fifth)) {
          const move = pitchToMidi(to[i] as Pitch) - pitchToMidi(p);
          expect(
            [-1, -2],
            `${formatKey(q.data.key)} ${q.data.analysis.text}: ${show([from, to])}`,
          ).toContain(move);
        }
      });
    }
  });
});
