import { DRILLS } from '../../../exercises/drills';
import type { CustomSetRow } from '../../../state/db';
import { T0 } from '../../../test/srsFixtures';
import {
  blocksOf,
  entryIsValid,
  exportSets,
  MAX_NAME,
  normalizeSet,
  parseSetsFile,
  SetFileError,
  setFileName,
} from './customSetFile';

const set = (over: Partial<CustomSetRow> = {}): CustomSetRow => ({
  id: 'set-1',
  name: 'Clefs',
  questions: 8,
  entries: [
    { drillId: 'notes.treble', tier: 0, mode: 'read' },
    { drillId: 'notes.bass', tier: 1, mode: 'write' },
  ],
  createdAt: T0,
  updatedAt: T0,
  ...over,
});

describe('custom set files', () => {
  it('checks entries against the drills', () => {
    expect(entryIsValid({ drillId: 'notes.treble', tier: 0, mode: 'read' }, DRILLS)).toBe(true);
    expect(entryIsValid({ drillId: 'nope', tier: 0, mode: 'read' }, DRILLS)).toBe(false);
    expect(entryIsValid({ drillId: 'notes.treble', tier: 99, mode: 'read' }, DRILLS)).toBe(false);
    // The major scale drill has no hear mode.
    expect(entryIsValid({ drillId: 'scales.major', tier: 0, mode: 'hear' }, DRILLS)).toBe(false);
  });

  it('turns a set into practice blocks, skipping entries the app lacks', () => {
    const s = set({ entries: [...set().entries, { drillId: 'gone', tier: 0, mode: 'read' }] });
    expect(blocksOf(s, DRILLS)).toEqual([
      { drillId: 'notes.treble', tier: 0, mode: 'read', reason: 'new', questions: 8 },
      { drillId: 'notes.bass', tier: 1, mode: 'write', reason: 'new', questions: 8 },
    ]);
  });

  it('normalizes a name and drops duplicate entries', () => {
    const first = set().entries[0];
    if (!first) throw new Error('no entry');
    const s = normalizeSet(set({ name: `  ${'x'.repeat(100)} `, entries: [first, { ...first }] }));
    expect(s.name).toHaveLength(MAX_NAME);
    expect(s.entries).toHaveLength(1);
  });

  it('round-trips through a file, keeping ids', () => {
    const text = exportSets([set()], T0);
    expect(parseSetsFile(text, DRILLS, T0)).toEqual({ sets: [set()], droppedEntries: 0 });
    expect(setFileName([set()], T0)).toMatch(/^undertone-clefs-\d{4}-\d{2}-\d{2}\.json$/);
    expect(setFileName([set(), set()], T0)).toMatch(/^undertone-sets-/);
  });

  it('drops unknown entries and empty sets, and says how many entries', () => {
    const text = exportSets(
      [
        set({ entries: [...set().entries, { drillId: 'later.drill', tier: 0, mode: 'read' }] }),
        set({ id: 'set-2', entries: [{ drillId: 'later.drill', tier: 0, mode: 'read' }] }),
      ],
      T0,
    );
    const parsed = parseSetsFile(text, DRILLS, T0);
    expect(parsed.sets.map((s) => s.id)).toEqual(['set-1']);
    expect(parsed.droppedEntries).toBe(2);
  });

  it('refuses files it can’t use', () => {
    expect(() => parseSetsFile('{', DRILLS)).toThrow(SetFileError);
    expect(() => parseSetsFile('{"app":"undertone","kind":"backup"}', DRILLS)).toThrow(
      /isn’t an Undertone practice-sets file/,
    );
    const newer = JSON.parse(exportSets([set()])) as { formatVersion: number };
    newer.formatVersion = 99;
    expect(() => parseSetsFile(JSON.stringify(newer), DRILLS)).toThrow(/newer version/);
    expect(() =>
      parseSetsFile(
        exportSets([set({ entries: [{ drillId: 'x', tier: 0, mode: 'read' }] })]),
        DRILLS,
      ),
    ).toThrow(/no sets/);
  });
});
