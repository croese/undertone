// Every built-in drill file loads, and every tier makes answerable questions in every mode it offers.
import { correctIntervalAnswer } from '../test/intervalAnswers';
import { DRILLS, drillById } from './drills';
import { createRng } from './framework/rng';

describe('built-in drills', () => {
  it('load and validate', () => {
    expect(DRILLS.length).toBeGreaterThanOrEqual(5);
    expect(drillById('intervals.seconds-thirds')?.title).toBe('Seconds and thirds');
    expect(drillById('nope')).toBeUndefined();
  });

  it('generate questions whose right answers check as right, in every tier and mode', () => {
    for (const drill of DRILLS) {
      for (const [t, tier] of drill.tiers.entries()) {
        for (const mode of drill.modes) {
          for (let seed = 0; seed < 25; seed++) {
            const q = drill.generator.generate(createRng(seed * 31 + t), tier.params, mode);
            const result = drill.generator.check(q, correctIntervalAnswer(q));
            expect(result.correct, `${drill.id} tier ${t} ${mode} ${q.id}`).toBe(true);
          }
        }
      }
    }
  });
});
