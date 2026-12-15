import { formatKey, isInKey, parseKeyId, sameKey } from '../../engine/key';
import { isCloselyRelated } from '../../engine/modulation';
import { pitchClass } from '../../engine/pitch';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import { type ModulationData, modulationGenerator, type ModulationParams } from './modulation';

const gen = modulationGenerator;
const many = (raw: Record<string, unknown>, mode: Mode, n = 60) => {
  const params = gen.parse(raw);
  const rng = createRng(22);
  return Array.from({ length: n }, () => gen.generate(rng, params, mode));
};
const optionIds = (q: Question<ModulationData>) =>
  q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];

describe('closely related keys (book §22.3)', () => {
  it('offers one closely related key among keys that are not', () => {
    for (const q of many({ task: 'related' }, 'read')) {
      const ids = optionIds(q);
      expect(ids).toHaveLength(4);
      const related = ids.map(parseKeyId).filter((k) => isCloselyRelated(q.data.from, k));
      expect(related).toHaveLength(1);
      expect(related[0] && sameKey(related[0], q.data.to)).toBe(true);
    }
  });

  it('asks for the signature of a named relation, and checks it', () => {
    const [q] = many({ task: 'related', keyModes: ['major'], degrees: [5] }, 'write', 1);
    if (!q) throw new Error('no question');
    expect(q.prompt.text).toBe(
      `Write the key signature of the dominant of ${formatKey(q.data.from)} (treble clef).`,
    );
    expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    const wrong = gen.check(q, { kind: 'keySignature', accidentals: [] });
    if (q.data.to.tonic.letter !== 'C') expect(wrong.correct).toBe(false);
  });

  it('explains why the parallel key is not closely related', () => {
    for (const q of many({ task: 'related' }, 'read', 30)) {
      const parallel = optionIds(q).find(
        (id) => parseKeyId(id).tonic.letter === q.data.from.tonic.letter && id !== q.data.answer,
      );
      if (!parallel) continue;
      const r = gen.check(q, { kind: 'choice', id: parallel });
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toContain('The parallel key shares the tonic');
      return;
    }
    throw new Error('no question offered the parallel key');
  });
});

describe('modulations through a pivot (book §22.4–22.6)', () => {
  it('voices a modulation that ends in the new key, the pivot named in both', () => {
    for (const q of many({ degrees: [5, 6] }, 'read')) {
      const { chords, pivot, to, from } = q.data;
      expect(chords?.at(-1) && sameKey(chords.at(-1)?.key ?? from, to)).toBe(true);
      expect(chords?.filter((c) => c.pivot)).toHaveLength(1);
      expect(pivot?.kind).toBe('diatonic');
      expect(q.data.voiced).toHaveLength(chords?.length ?? -1);
      expect(q.prompt.staff?.clef).toBe('grand');
      expect(optionIds(q)).toContain(q.data.answer);
    }
  });

  it('asks the new key against keys the same pivot chord could lead to', () => {
    const qs = many({ degrees: [5], keyModes: ['major'], ask: ['newKey'] }, 'read', 20);
    for (const q of qs) {
      expect(q.data.ask).toBe('newKey');
      expect(optionIds(q).length).toBeGreaterThanOrEqual(3);
      // Every wrong key has the pivot chord in it too: the answer is in the chords after the pivot.
      const pivotTones = q.data.pivot?.toChord.tones ?? [];
      const sharing = optionIds(q)
        .map(parseKeyId)
        .filter((k) => pivotTones.every((t) => isInKey(t, k)));
      expect(sharing.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('asks the pivot as numerals in both keys, with the pivot hidden in the prompt', () => {
    for (const q of many({ ask: ['pivot'], keyModes: ['major'], degrees: [5] }, 'read', 20)) {
      expect(q.data.ask).toBe('pivot');
      expect(q.prompt.text).toContain('?');
      const right = gen.check(q, gen.solve(q));
      expect(right.correct).toBe(true);
      expect(right.feedback.message).toContain(`= ${q.data.pivot?.to.text ?? ''} in`);
      const wrongId = optionIds(q).find((id) => id !== q.data.answer);
      if (wrongId) {
        const wrong = gen.check(q, { kind: 'choice', id: wrongId });
        expect(wrong.correct).toBe(false);
        expect(wrong.confusion?.topic).toBe('modulation');
      }
    }
  });

  it('by ear, names where it went from the cadence that set up the key', () => {
    for (const q of many({ keyModes: ['major'], degrees: [4, 5, 6] }, 'hear', 30)) {
      expect(q.prompt.context).toBeDefined();
      const labels = q.input.kind === 'choice' ? q.input.options.map((o) => o.label) : [];
      expect(labels).toHaveLength(3);
      expect(labels).toEqual(
        expect.arrayContaining([
          'the subdominant (IV)',
          'the dominant (V)',
          'the relative minor (vi)',
        ]),
      );
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
  });

  it('uses chromatic pivots, into the parallel key too', () => {
    const qs = many({ keyModes: ['major'], degrees: [1, 5], pivotKinds: ['chromatic'] }, 'read');
    expect(qs.every((q) => q.data.pivot?.kind === 'chromatic')).toBe(true);
    expect(
      qs.some(
        (q) => q.data.to.mode === 'minor' && q.data.to.tonic.letter === q.data.from.tonic.letter,
      ),
    ).toBe(true);
  });

  it('modulates enharmonically by the chord type asked (ch. 23)', () => {
    for (const quality of ['dom7', 'dim7', 'aug'] as const) {
      const qs = many(
        { degrees: [], pivotKinds: ['enharmonic'], qualities: [quality], maxKeyAccidentals: 2 },
        'read',
        20,
      );
      for (const q of qs) {
        expect(q.data.pivot?.kind).toBe('enharmonic');
        const type = q.data.pivot?.toChord.quality;
        expect(quality === 'dom7' ? ['dom7', 'ger6', 'enGer6'] : [quality]).toContain(type);
        expect(gen.check(q, gen.solve(q)).correct).toBe(true);
      }
    }
  });
});

describe.each(DRILLS.filter((d) => d.generator.id === 'modulation').map((d) => [d.id, d] as const))(
  '%s',
  (_, drill) => {
    it('makes questions with at least two choices in every tier and mode, and its solution is right', () => {
      for (const [t, tier] of drill.tiers.entries()) {
        const params = tier.params as ModulationParams;
        for (const mode of drill.modes) {
          const rng = createRng(t + 7);
          for (let i = 0; i < 25; i++) {
            const q = gen.generate(rng, params, mode);
            if (mode !== 'write') expect(optionIds(q).length).toBeGreaterThanOrEqual(2);
            expect(gen.check(q, gen.solve(q)).correct, q.id).toBe(true);
          }
        }
      }
    });

    it('never offers the same option twice, nor two keys that sound the same (review of M6c)', () => {
      for (const [t, tier] of drill.tiers.entries()) {
        const params = tier.params as ModulationParams;
        for (const mode of drill.modes) {
          const rng = createRng(t + 101);
          for (let i = 0; i < 100; i++) {
            const q = gen.generate(rng, params, mode);
            const ids = optionIds(q);
            expect(new Set(ids).size, q.id).toBe(ids.length);
            if (q.data.ask !== 'pivot') {
              const sounds = ids.map((id) => {
                const k = parseKeyId(id);
                return `${String(pitchClass(k.tonic))} ${k.mode}`;
              });
              expect(new Set(sounds).size, q.id).toBe(sounds.length);
            }
          }
        }
      }
    }, 30_000);
  },
);
