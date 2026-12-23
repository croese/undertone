import { drillById } from '../../../exercises/drills';
import { weakSpotKey } from '../../../srs/weakSpots';
import { targetedDrill } from './targeted';

describe('targeted drills', () => {
  it("keeps a targeted drill for a unison and a 10th practice-only, though it can't narrow it", () => {
    const drill = drillById('intervals.size');
    if (!drill) throw new Error('no drill');
    const spot = (expected: string, given: string) =>
      targetedDrill(drill, 2, weakSpotKey('intervalSize', expected, given));
    for (const wide of ['10th', '11th', '12th', '13th']) {
      expect(spot(wide, 'unison')).toMatchObject({ narrowed: false });
      expect(spot(wide, 'unison')?.drill.tiers[2]?.params).toEqual(drill.tiers[2]?.params);
    }
    expect(spot('9th', 'unison')).toMatchObject({ narrowed: true });
    expect(spot('10th', '12th')).toMatchObject({ narrowed: true });
  });
});
