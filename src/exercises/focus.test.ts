/**
 * Targeted drills (M3b): for every built-in drill, a wrong multiple-choice answer logs a confusion that
 * the generator can narrow its params to, and the narrowed drill asks only about the confused pair.
 */
import { describe, expect, it } from 'vitest';
import { chordSymbol, parseChordSymbol } from '../engine/chord';
import { GENERATORS as registry } from './registry';
import { DRILLS } from './drills';
import { createRng } from './framework/rng';
import type { Answer, Question } from './framework/types';

/** Topics a generator logs that can't be narrowed to a pair of params (by design). */
const NOT_NARROWED = new Set([
  'inversion',
  'chordRoot',
  'parallelsByEar',
  'openClosed',
  'tritoneSubstitute',
  'polychord',
  'zRelation',
  'rowNumber',
  'phaseShift',
  'noteValue-fit',
  'noteValue-beats',
  'noteValue-sum',
  'noteValue-tuplet',
]);

/**
 * What a choice answer is "about", ignoring what a focus doesn't narrow: a Roman numeral's inversion,
 * a chord symbol's root and bass (its quality counts), a row form's number, the subtonic vs leading tone (both 7̂).
 */
function answerKey(q: Question, a: Answer): string {
  if (a.kind !== 'choice') return JSON.stringify(a);
  if (q.generator === 'roman') return a.id.split('/')[0] ?? a.id;
  if (q.generator === 'rowForm') return a.id.replace(/\d+/, '');
  if (q.generator === 'scaleDegree') return a.id.replace('s', '');
  if (q.generator === 'secondary') return a.id.split('|').slice(0, 2).join('|');
  if (q.generator === 'chordAnalysis') return a.id.replace(/^[A-G][♯♭]?|\/.*$/g, '');
  if (q.generator === 'chord') {
    try {
      return parseChordSymbol(a.id).quality;
    } catch {
      return a.id;
    }
  }
  return a.id;
}

function wrongChoice(q: Question, right: Answer): string | undefined {
  if (q.input.kind !== 'choice' || right.kind !== 'choice') return undefined;
  return q.input.options.find((o) => o.id !== right.id)?.id;
}

const cases = DRILLS.flatMap((drill) =>
  drill.generator.focus
    ? drill.modes.flatMap((mode) =>
        drill.tiers.map((tier, t) => ({ drill, mode, tier, t, name: `${drill.id} ${mode} ${t}` })),
      )
    : [],
);

describe('targeted drills: focus on a confusion', () => {
  it('covers the generators that can narrow', () => {
    const ids = new Set(cases.map((c) => c.drill.generator.id));
    expect([...ids].sort()).toEqual(
      [
        'cadence',
        'chord',
        'chordAnalysis',
        'chromatic',
        'interval',
        'intervalInversion',
        'intervalSize',
        'meter',
        'noteValue',
        'rhythmErrors',
        'roman',
        'scale',
        'scaleDegree',
        'secondary',
        'voiceLeading',
        'embellish',
        'counterpoint',
        'phraseForm',
        'popForm',
        'texture',
        'contrast',
        'smallForm',
        'largeForm',
        'jazzChord',
        'jazzProgression',
        'chordScale',
        'sonority',
        'setClass',
        'rowForm',
        'process',
      ].sort(),
    );
  });

  it.each(cases)(
    '$name',
    ({ drill, mode, tier }) => {
      const gen = drill.generator;
      const focus = gen.focus?.bind(gen);
      if (!focus) return;
      let narrowed = 0;
      let unnarrowable = 0;
      for (let i = 0; i < 12; i++) {
        const q = gen.generate(createRng(1000 + i), tier.params, mode);
        const right = gen.solve(q);
        const wrongId = wrongChoice(q, right);
        if (wrongId === undefined) continue;
        const result = gen.check(q, { kind: 'choice', id: wrongId });
        expect(result.correct).toBe(false);
        const confusion = result.confusion;
        expect(confusion, 'a wrong choice logs a confusion').toBeDefined();
        if (!confusion) continue;
        const params = focus(tier.params, confusion);
        if (NOT_NARROWED.has(confusion.topic)) {
          expect(params).toBeNull();
          unnarrowable++;
          continue;
        }
        expect(
          params,
          `${confusion.topic}: ${confusion.expected} / ${confusion.given}`,
        ).not.toBeNull();
        // Valid params, and questions only about the two confused answers.
        const parsed = gen.parse(params);
        const keys = new Set<string>();
        for (let j = 0; j < 30; j++) {
          const nq = gen.generate(createRng(5000 + j), parsed, mode);
          const answer = gen.solve(nq);
          expect(gen.check(nq, answer).correct).toBe(true);
          keys.add(answerKey(nq, answer));
        }
        expect(keys.size).toBeLessThanOrEqual(2);
        narrowed++;
      }
      if (mode === 'read' || mode === 'hear') {
        const q = gen.generate(createRng(1), tier.params, mode);
        if (
          q.input.kind === 'choice' &&
          !(q.generator === 'chord' && /inversion/i.test(q.prompt.text))
        )
          expect(narrowed + unnarrowable).toBeGreaterThan(0);
      }
    },
    30_000,
  );

  it('returns null for confusions from other topics or labels it does not know', () => {
    for (const drill of DRILLS) {
      const focus = drill.generator.focus?.bind(drill.generator);
      if (!focus) continue;
      const params = drill.tiers[0]?.params;
      expect(focus(params, { topic: 'nonsense', expected: 'a', given: 'b' })).toBeNull();
    }
  });

  it('narrows written and played chords by the quality of what was entered', () => {
    const chord = registry.get('chord');
    const params = chord?.parse({ qualities: ['maj', 'min', 'dom7'] });
    const C = { letter: 'C' as const, accidental: 0 };
    for (const q of ['min', 'dim', 'aug', 'dom7', 'maj7', 'min7', 'hdim7', 'dim7'] as const) {
      expect(
        chord?.focus?.(params, { topic: 'chord:maj', expected: 'C', given: chordSymbol(C, q) }),
      ).toMatchObject({ qualities: ['maj', q] });
    }
    // Notes that aren't a chord: nothing to narrow to.
    expect(
      chord?.focus?.(params, { topic: 'chord:maj', expected: 'C', given: 'C4 D4' }),
    ).toBeNull();
  });

  it("doesn't narrow a played scale degree to a pitch name", () => {
    const degree = registry.get('scaleDegree');
    const params = degree?.parse({});
    expect(
      degree?.focus?.(params, { topic: 'degree:major', expected: '5̂', given: 'G♯' }),
    ).toBeNull();
    expect(
      degree?.focus?.(params, {
        topic: 'degree:minor',
        expected: 'the subtonic',
        given: '6̂ (submediant)',
      }),
    ).toMatchObject({ keyModes: ['minor'], degrees: [7, 6] });
  });
});
