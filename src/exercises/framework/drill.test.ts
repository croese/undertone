import { intervalGenerator } from '../generators/interval';
import { compareSections, DrillError, focusDrill, loadDrill, loadDrills } from './drill';
import type { Generator } from './types';

const generators = new Map<string, Generator>([['interval', intervalGenerator]]);

const valid = {
  id: 'intervals.test',
  title: 'Test',
  description: 'A test drill.',
  chapter: 5,
  section: '5.2',
  generator: 'interval',
  modes: ['read', 'hear'],
  params: { intervals: ['M3', 'm3'] },
  tiers: [
    { label: 'Easy', params: { clefs: ['treble'] } },
    { label: 'Harder', params: { clefs: ['bass'], intervals: ['M6'] } },
  ],
};

describe('loadDrill', () => {
  it('validates and merges each tier over the shared params', () => {
    const drill = loadDrill(valid, generators);
    expect(drill.generator).toBe(intervalGenerator);
    expect(drill.tiers[0]?.params).toMatchObject({ intervals: ['M3', 'm3'], clefs: ['treble'] });
    // Tier params override shared ones key by key; defaults fill the rest.
    expect(drill.tiers[1]?.params).toMatchObject({
      intervals: ['M6'],
      clefs: ['bass'],
      directions: ['up'],
    });
  });

  it('keeps a tier target time for timed drills', () => {
    const timed = {
      ...valid,
      tiers: [{ label: 'Timed', params: {}, targetMs: 3000 }, ...valid.tiers],
    };
    const drill = loadDrill(timed, generators);
    expect(drill.tiers[0]?.targetMs).toBe(3000);
    expect(drill.tiers[1]).not.toHaveProperty('targetMs');
    expect(() =>
      loadDrill({ ...valid, tiers: [{ label: 'Bad', params: {}, targetMs: -1 }] }, generators),
    ).toThrow(DrillError);
  });

  it('names the file and the problem when the JSON is wrong', () => {
    expect(() => loadDrill({ ...valid, id: 'Bad Id' }, generators, 'x.json')).toThrow(/x\.json/);
    expect(() => loadDrill({ ...valid, extra: 1 }, generators)).toThrow(DrillError);
    expect(() => loadDrill({ ...valid, generator: 'nope' }, generators)).toThrow(
      /unknown generator "nope"/,
    );
    expect(() => loadDrill({ ...valid, modes: ['dance'] }, generators)).toThrow(DrillError);
    expect(() => loadDrill({ ...valid, tiers: [] }, generators)).toThrow(DrillError);
    expect(() =>
      loadDrill({ ...valid, tiers: [{ label: 'Bad', params: { intervals: ['P3'] } }] }, generators),
    ).toThrow(/tier 1 \("Bad"\)/);
  });

  it('rejects modes the generator lacks', () => {
    const readOnly = { ...intervalGenerator, modes: ['read'] } as unknown as Generator;
    expect(() => loadDrill(valid, new Map([['interval', readOnly]]))).toThrow(/no hear mode/);
  });
});

describe('loadDrills', () => {
  it('orders within a section by "order", then id', () => {
    const files = [
      { source: 'z', raw: { ...valid, id: 'z', order: 1 } },
      { source: 'y', raw: { ...valid, id: 'y', order: 2 } },
      { source: 'x', raw: { ...valid, id: 'x', order: 2 } },
    ];
    expect(loadDrills(files, generators).map((d) => d.id)).toEqual(['z', 'x', 'y']);
  });

  it('sorts by book section and rejects duplicate ids', () => {
    const a = { ...valid, id: 'a', section: '5.10' };
    const b = { ...valid, id: 'b', section: '5.2' };
    expect(
      loadDrills(
        [
          { source: 'a', raw: a },
          { source: 'b', raw: b },
        ],
        generators,
      ).map((d) => d.id),
    ).toEqual(['b', 'a']);
    expect(() =>
      loadDrills(
        [
          { source: 'a', raw: a },
          { source: 'a2', raw: a },
        ],
        generators,
      ),
    ).toThrow(/a2: duplicate id "a"/);
  });

  it('compares sections numerically', () => {
    expect(compareSections('5.2', '5.10')).toBeLessThan(0);
    expect(compareSections('5', '5.1')).toBeGreaterThan(0); // a chapter's extras come last
    expect(compareSections('5', '6.1')).toBeLessThan(0);
    expect(compareSections('5', '5')).toBe(0);
    expect(compareSections('6.1', '6.1')).toBe(0);
  });
});

describe('focusDrill', () => {
  const drill = loadDrill(
    {
      ...valid,
      params: { intervals: ['M3', 'm3', 'P4', 'P5'] },
      tiers: [...valid.tiers, { label: 'Top', params: {} }],
    },
    generators,
  );

  it('narrows the tier to the confused pair and drops harder tiers', () => {
    const { drill: focused, narrowed } = focusDrill(drill, 0, {
      topic: 'interval',
      expected: 'P4',
      given: 'P5',
    });
    expect(narrowed).toBe(true);
    expect(focused.tiers).toHaveLength(1);
    expect(focused.tiers[0]?.params).toMatchObject({ intervals: ['P4', 'P5'], clefs: ['treble'] });
    expect(focused.id).toBe(drill.id);
    expect(drill.tiers[0]?.params).toMatchObject({ intervals: ['M3', 'm3', 'P4', 'P5'] });
  });

  it('keeps the tier as it is when the confusion cannot be narrowed', () => {
    const { drill: focused, narrowed } = focusDrill(drill, 1, {
      topic: 'interval',
      expected: 'M6',
      given: 'not an interval',
    });
    expect(narrowed).toBe(false);
    expect(focused.tiers).toHaveLength(2);
    expect(focused.tiers[1]?.params).toBe(drill.tiers[1]?.params);
    expect(() => focusDrill(drill, 9, { topic: 'interval', expected: 'a', given: 'b' })).toThrow();
  });
});
