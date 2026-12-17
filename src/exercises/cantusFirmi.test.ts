import {
  checkCounterpoint,
  slotCount,
  solveCounterpoint,
  type Species,
} from '../engine/counterpoint';
import { pitchToMidi } from '../engine/pitch';
import { createRng } from './framework/rng';
import { CANTUS_FIRMI, FUX_IDS, cantusFirmus } from './cantusFirmi';

describe('the cantus firmi', () => {
  it('has Fux’s six, one per mode, and each ends on its final', () => {
    expect(FUX_IDS).toHaveLength(6);
    for (const c of CANTUS_FIRMI) {
      expect(cantusFirmus(c.id)).toBe(c);
      const first = c.notes[0];
      const last = c.notes.at(-1);
      expect(first?.letter, c.id).toBe(c.mode.final.letter);
      expect(last?.letter, c.id).toBe(c.mode.final.letter);
      // Within a 10th, as a cantus firmus should be.
      const midis = c.notes.map(pitchToMidi);
      expect(Math.max(...midis) - Math.min(...midis), c.id).toBeLessThanOrEqual(16);
    }
  });

  it('can be set in every species, above and below, with no errors or warnings', () => {
    for (const c of CANTUS_FIRMI) {
      for (const species of [1, 2, 3, 4] as Species[]) {
        for (const cfAbove of species === 4 ? [false] : [false, true]) {
          const e = { cf: c.notes, mode: c.mode, species, cfAbove };
          const rng = createRng(5);
          const line = solveCounterpoint(e, () => rng.next());
          expect(line, `${c.id} species ${String(species)}`).not.toBeNull();
          if (!line) continue;
          expect(line).toHaveLength(slotCount(species, c.notes.length));
          expect(checkCounterpoint(e, line), `${c.id} species ${String(species)}`).toEqual([]);
        }
      }
    }
  }, 60_000);
});
