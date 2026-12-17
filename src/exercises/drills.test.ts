// Every built-in drill file loads, and every tier makes answerable questions in every mode it offers.
import { DRILLS, drillById } from './drills';
import { createRng } from './framework/rng';

describe('built-in drills', () => {
  it('load and validate', () => {
    expect(DRILLS.length).toBeGreaterThanOrEqual(5);
    expect(drillById('intervals.seconds-thirds')?.title).toBe('Seconds and thirds');
    expect(drillById('nope')).toBeUndefined();
  });

  // One test per drill, so each has its own time budget and a failure names the drill. 30 s: the counterpoint
  // drills (M7c) find their model solutions as they go: third species takes ~5 s alone, and much longer
  // when every test file runs at once.
  it.each(DRILLS.map((d) => [d.id, d] as const))(
    '%s generates questions whose right answers check as right, in every tier and mode',
    (_id, drill) => {
      for (const [t, tier] of drill.tiers.entries()) {
        for (const mode of drill.modes) {
          for (let seed = 0; seed < 25; seed++) {
            const q = drill.generator.generate(createRng(seed * 31 + t), tier.params, mode);
            const result = drill.generator.check(q, drill.generator.solve(q));
            expect(result.correct, `${drill.id} tier ${String(t)} ${mode} ${q.id}`).toBe(true);
          }
        }
      }
    },
    30_000,
  );
});
