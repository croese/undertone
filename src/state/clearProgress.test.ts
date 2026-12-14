import { clearProgress, resetDrill } from './clearProgress';
import { type SessionRow, UndertoneDB } from './db';
import type { SrsItem } from '../srs/items';

let n = 0;
let db: UndertoneDB;
beforeEach(async () => {
  db = new UndertoneDB(`clear-test-${String(n++)}`);
  await fill('intervals.perfect');
  await fill('notes.treble');
  await db.settings.bulkPut([
    { id: 'settings', state: { theme: 'dark' }, version: 1 },
    { id: 'lessons', state: { opened: { a: 1 } }, version: 1 },
    { id: 'placement', state: { last: null, placed: ['a'] }, version: 1 },
    { id: 'backup', state: { lastBackupAt: 5 }, version: 1 },
  ]);
});
afterEach(async () => {
  await db.delete();
});

function item(drillId: string): SrsItem {
  return {
    id: `${drillId}/0/read`,
    drillId,
    tier: 0,
    mode: 'read',
    card: {
      due: 2,
      lastReview: 1,
      stability: 1,
      difficulty: 5,
      state: 2,
      scheduleStatus: 'review',
      scheduledDays: 1,
      learningStep: 0,
      reps: 1,
      lapses: 0,
      cardId: drillId,
    },
    introducedAt: 1,
    lastAccuracy: 1,
    unlockedNext: false,
  };
}

async function fill(drillId: string) {
  await db.srsItems.put(item(drillId));
  const session: SessionRow = {
    itemId: `${drillId}/0/read`,
    drillId,
    tier: 0,
    mode: 'read',
    total: 1,
    correct: 0,
    baseAccuracy: 0,
    rating: 'again',
    medianMs: 1,
    date: 1,
  };
  const sessionId = (await db.sessions.add(session)) ?? 0;
  const common = { sessionId, drillId, tier: 0, mode: 'read' as const, date: 1 };
  await db.attempts.add({ ...common, questionId: 'q', correct: false, ms: 1 });
  await db.mistakes.add({ ...common, topic: 't', expected: 'a', given: 'b' });
}

const ids = async () => (await db.settings.toArray()).map((r) => r.id).sort();

describe('clearProgress', () => {
  it('deletes progress and lesson state, keeping settings and the backup date', async () => {
    await clearProgress({ keepSettings: true }, db);
    for (const table of [db.srsItems, db.sessions, db.attempts, db.mistakes]) {
      expect(await table.count()).toBe(0);
    }
    expect(await ids()).toEqual(['backup', 'settings']);
  });

  it('can delete settings too, but never the backup date or custom sets', async () => {
    await db.customSets.put({
      id: 's',
      name: 'Mine',
      questions: 8,
      entries: [],
      createdAt: 1,
      updatedAt: 1,
    });
    await clearProgress({ keepSettings: false }, db);
    expect(await ids()).toEqual(['backup']);
    expect(await db.customSets.count()).toBe(1);
  });
});

describe('resetDrill', () => {
  it('forgets one drill and leaves the others', async () => {
    await resetDrill('intervals.perfect', db);
    expect((await db.srsItems.toArray()).map((i) => i.drillId)).toEqual(['notes.treble']);
    expect((await db.sessions.toArray()).map((s) => s.drillId)).toEqual(['notes.treble']);
    expect(await db.attempts.count()).toBe(1);
    expect(await db.mistakes.count()).toBe(1);
    expect(await db.settings.count()).toBe(4);
  });
});
