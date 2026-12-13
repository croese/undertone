import { DAY, T0, item } from '../test/srsFixtures';
import type { SrsItem } from './items';
import { BLOCK_QUESTIONS, buildPractice, dueItems, newMaterial, reviewQueue } from './practice';

const drills = [
  { id: 'a', modes: ['read', 'hear', 'write', 'play'] as const, tierCount: 2 },
  { id: 'b', modes: ['read', 'write'] as const, tierCount: 1 },
];
const map = (...items: SrsItem[]) => new Map(items.map((i) => [i.id, i]));

describe('review queue', () => {
  it('lists due items, most overdue first', () => {
    const items = [
      item('a', 0, 'read', T0 - DAY),
      item('a', 0, 'hear', T0 + DAY),
      item('b', 0, 'read', T0 - 3 * DAY),
    ];
    expect(dueItems(items, T0).map((i) => i.id)).toEqual(['b/0/read', 'a/0/read']);
    expect(reviewQueue(items, T0)).toEqual([
      { drillId: 'b', tier: 0, mode: 'read', reason: 'review', questions: BLOCK_QUESTIONS },
      { drillId: 'a', tier: 0, mode: 'read', reason: 'review', questions: BLOCK_QUESTIONS },
    ]);
  });
});

describe('new material', () => {
  it('rotates modes in course order, lowest open tier first', () => {
    expect(newMaterial(drills, new Map()).map((k) => `${k.drillId}/${k.tier}/${k.mode}`)).toEqual([
      'a/0/read',
      'a/0/hear',
      'a/0/write',
      'a/0/play',
      'b/0/read',
      'b/0/write',
    ]);
  });

  it('draws from the earliest two chapters with new material before later ones', () => {
    const course = [
      { id: 'notes', modes: ['read', 'write'] as const, tierCount: 1, chapter: 1 },
      { id: 'keys', modes: ['read'] as const, tierCount: 1, chapter: 2 },
      { id: 'minor', modes: ['read', 'hear'] as const, tierCount: 1, chapter: 3 },
    ];
    const keys = (items: ReadonlyMap<string, SrsItem>) =>
      newMaterial(course, items).map((k) => `${k.drillId}/${k.mode}`);
    // No hear drill in chapters 1–2, so the chapter 3 one waits its turn.
    expect(keys(new Map())).toEqual([
      'notes/read',
      'notes/write',
      'keys/read',
      'minor/read',
      'minor/hear',
    ]);
    // Once chapter 1 is started, chapter 3 is in the window.
    expect(keys(map(item('notes', 0, 'read', T0), item('notes', 0, 'write', T0)))).toEqual([
      'keys/read',
      'minor/hear',
      'minor/read',
    ]);
  });

  it('offers a next tier only once it is unlocked', () => {
    const started = map(
      item('a', 0, 'read', T0 + DAY, true),
      item('a', 0, 'hear', T0 + DAY, false),
    );
    const keys = newMaterial(drills, started).map((k) => `${k.drillId}/${k.tier}/${k.mode}`);
    expect(keys).toContain('a/1/read');
    expect(keys).not.toContain('a/1/hear');
    expect(keys).not.toContain('a/0/read');
  });
});

describe('Practice today', () => {
  it('fills a first session with new material', () => {
    const plan = buildPractice({ drills, items: new Map(), now: T0, minutes: 5 });
    // 5 minutes ≈ 4 blocks of 8 questions at ~10 s each.
    expect(plan).toHaveLength(4);
    expect(plan.every((b) => b.reason === 'new')).toBe(true);
    expect(plan.map((b) => b.mode)).toEqual(['read', 'hear', 'write', 'play']);
  });

  it('mixes due reviews (about 70%) with new material', () => {
    const due = ['read', 'hear', 'write', 'play'].map((m) =>
      item('a', 0, m as 'read', T0 - DAY, false),
    );
    const plan = buildPractice({ drills, items: map(...due), now: T0, minutes: 5 });
    // 4 blocks: 3 reviews (70%, rounded up) with the new block spread in.
    expect(plan.map((b) => b.reason)).toEqual(['review', 'review', 'review', 'new']);
    expect(plan.filter((b) => b.reason === 'new').map((b) => b.drillId)).toEqual(['b']);
  });

  it('gives spare blocks to reviews when there is no new material, and is empty when caught up', () => {
    const all = [
      ...['read', 'hear', 'write', 'play'].flatMap((m) => [
        item('a', 0, m as 'read', T0 - DAY, true),
        item('a', 1, m as 'read', T0 - DAY),
      ]),
      item('b', 0, 'read', T0 - DAY),
      item('b', 0, 'write', T0 - DAY),
    ];
    const plan = buildPractice({ drills, items: map(...all), now: T0, minutes: 5 });
    expect(plan).toHaveLength(4);
    expect(plan.every((b) => b.reason === 'review')).toBe(true);
    const notDue = all.map((i) => ({ ...i, card: { ...i.card, due: T0 + DAY } }));
    expect(buildPractice({ drills, items: map(...notDue), now: T0, minutes: 15 })).toEqual([]);
  });

  it('always plans at least one block', () => {
    expect(buildPractice({ drills, items: new Map(), now: T0, minutes: 0 })).toHaveLength(1);
  });
});
