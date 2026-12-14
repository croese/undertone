import { db as appDb, type SessionRow, UndertoneDB } from './db';
import { useLessonStore } from './lessonStore';
import { usePlacementStore } from './placementStore';
import { useProgressStore } from './progressStore';
import {
  backupFileName,
  backupIsDue,
  BackupError,
  exportBackup,
  parseBackup,
  reloadStores,
  restoreBackup,
} from './backup';
import type { SrsItem } from '../srs/items';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1);

let n = 0;
let db: UndertoneDB;
beforeEach(() => {
  db = new UndertoneDB(`backup-test-${String(n++)}`);
});
afterEach(async () => {
  await db.delete();
});

function item(id: string, lastReview: number | null, lastAccuracy = 0.9): SrsItem {
  const [drillId = '', tier = '0'] = id.split('/');
  return {
    id,
    drillId,
    tier: Number(tier),
    mode: 'read',
    card: {
      due: (lastReview ?? T0) + DAY,
      lastReview,
      stability: 3,
      difficulty: 5,
      state: 2,
      scheduleStatus: 'review',
      scheduledDays: 1,
      learningStep: 0,
      reps: lastReview === null ? 0 : 1,
      lapses: 0,
      cardId: id,
    },
    introducedAt: T0,
    lastAccuracy,
    unlockedNext: false,
  };
}

function session(date: number, itemId = 'intervals.perfect/0/read'): SessionRow {
  return {
    itemId,
    drillId: 'intervals.perfect',
    tier: 0,
    mode: 'read',
    total: 2,
    correct: 1,
    baseAccuracy: 0.5,
    rating: 'again',
    medianMs: 1000,
    date,
  };
}

/** A database with one item and one session with one attempt and one mistake. */
async function fill(target: UndertoneDB, date: number, review: number, accuracy = 0.9) {
  await target.srsItems.put(item('intervals.perfect/0/read', review, accuracy));
  const sessionId = (await target.sessions.add(session(date))) ?? 0;
  await target.attempts.add({
    sessionId,
    drillId: 'intervals.perfect',
    tier: 0,
    mode: 'read',
    questionId: 'q',
    correct: false,
    ms: 900,
    date,
  });
  await target.mistakes.add({
    sessionId,
    drillId: 'intervals.perfect',
    tier: 0,
    mode: 'read',
    topic: 'P4',
    expected: 'P4',
    given: 'P5',
    date,
  });
}

describe('exportBackup and parseBackup', () => {
  it('round-trips every table through JSON', async () => {
    await fill(db, T0, T0);
    await db.settings.put({ id: 'lessons', state: { opened: { a: T0 } }, version: 1 });
    const file = await exportBackup(db, T0 + DAY);
    expect(file).toMatchObject({ app: 'undertone', kind: 'backup', formatVersion: 1 });
    expect(file.dbVersion).toBe(db.verno);
    const back = parseBackup(JSON.stringify(file), db);
    expect(back).toEqual(file);
    expect(back.tables.attempts).toHaveLength(1);
  });

  it('reads a file from before custom sets (Dexie v2) as having none', async () => {
    const file = await exportBackup(db);
    const old = { ...file, dbVersion: 2, tables: { ...file.tables } } as Record<string, unknown>;
    delete (old.tables as Record<string, unknown>).customSets;
    expect(parseBackup(JSON.stringify(old), db).tables.customSets).toEqual([]);
  });

  it('refuses text that is not a backup', () => {
    expect(() => parseBackup('not json', db)).toThrow(BackupError);
    expect(() => parseBackup('{"hello":1}', db)).toThrow('isn’t an Undertone backup');
    expect(() => parseBackup('{"app":"undertone","kind":"backup"}', db)).toThrow('damaged');
  });

  it('refuses a backup from a newer database version', async () => {
    const file = await exportBackup(db);
    const newer = { ...file, dbVersion: db.verno + 1 };
    expect(() => parseBackup(JSON.stringify(newer), db)).toThrow('newer version');
  });

  it('names the file by date', () => {
    expect(backupFileName(T0)).toBe('undertone-backup-2026-12-01.json');
  });
});

describe('restoreBackup', () => {
  it('replace: the database becomes the file', async () => {
    const other = new UndertoneDB(`backup-test-${String(n++)}`);
    await fill(other, T0, T0);
    const file = await exportBackup(other);
    await other.delete();

    await fill(db, T0 + 5 * DAY, T0 + 5 * DAY);
    await db.settings.put({ id: 'settings', state: { theme: 'dark' }, version: 1 });
    await restoreBackup(file, 'replace', db);

    expect(await db.sessions.toArray()).toEqual(file.tables.sessions);
    expect(await db.attempts.count()).toBe(1);
    expect(await db.settings.count()).toBe(0);
    expect((await db.srsItems.toArray())[0]?.card.lastReview).toBe(T0);
  });

  it('merge: keeps both histories, newest item, and links children to new session ids', async () => {
    const other = new UndertoneDB(`backup-test-${String(n++)}`);
    await fill(other, T0, T0 + 9 * DAY, 0.4); // reviewed later elsewhere
    await other.sessions.add(session(T0 + 9 * DAY));
    await other.srsItems.put(item('notes.treble/0/read', T0));
    await other.settings.put({ id: 'settings', state: { theme: 'light' }, version: 1 });
    await other.settings.put({ id: 'lessons', state: { opened: { a: T0, b: T0 } }, version: 1 });
    const file = await exportBackup(other);
    await other.delete();

    await fill(db, T0 + DAY, T0 + DAY, 0.9);
    await db.settings.put({ id: 'settings', state: { theme: 'dark' }, version: 1 });
    await db.settings.put({
      id: 'lessons',
      state: { opened: { a: T0 + DAY, c: T0 } },
      version: 1,
    });
    await restoreBackup(file, 'merge', db);

    expect(await db.sessions.count()).toBe(3);
    const attempts = await db.attempts.toArray();
    expect(attempts).toHaveLength(2);
    const sessionIds = new Set((await db.sessions.toArray()).map((s) => s.id));
    for (const a of attempts) expect(sessionIds.has(a.sessionId)).toBe(true);
    expect(new Set(attempts.map((a) => a.sessionId)).size).toBe(2);
    expect(await db.mistakes.count()).toBe(2);

    expect((await db.srsItems.get('intervals.perfect/0/read'))?.lastAccuracy).toBe(0.4);
    expect(await db.srsItems.get('notes.treble/0/read')).toBeDefined();
    expect((await db.settings.get('settings'))?.state).toEqual({ theme: 'dark' });
    expect((await db.settings.get('lessons'))?.state).toEqual({
      opened: { a: T0, b: T0, c: T0 },
    });
  });

  it('merge: joins placed lessons and keeps the latest placement result', async () => {
    const result = (at: number, placed: string[]) => ({ at, placed, stoppedAt: null });
    await db.settings.put({
      id: 'placement',
      state: { last: result(T0, ['a']), placed: ['a'] },
      version: 1,
    });
    const file = await exportBackup(db);
    file.tables.settings = [
      { id: 'placement', state: { last: result(T0 + DAY, ['b']), placed: ['b'] }, version: 1 },
    ];
    await restoreBackup(file, 'merge', db);
    expect((await db.settings.get('placement'))?.state).toEqual({
      last: result(T0 + DAY, ['b']),
      placed: ['a', 'b'],
    });
  });

  it('custom sets: replace takes the file’s, merge keeps the newer copy of each', async () => {
    const set = (id: string, name: string, updatedAt: number) => ({
      id,
      name,
      questions: 8,
      entries: [{ drillId: 'notes.treble', tier: 0, mode: 'read' as const }],
      createdAt: T0,
      updatedAt,
    });
    await db.customSets.bulkPut([set('a', 'Mine, newer', T0 + DAY), set('b', 'Mine, older', T0)]);
    const file = await exportBackup(db);
    file.tables.customSets = [
      set('a', 'Theirs, older', T0),
      set('b', 'Theirs, newer', T0 + DAY),
      set('c', 'Theirs only', T0),
    ];
    await restoreBackup(file, 'merge', db);
    expect((await db.customSets.toArray()).map((s) => s.name).sort()).toEqual([
      'Mine, newer',
      'Theirs only',
      'Theirs, newer',
    ]);
    await restoreBackup(file, 'replace', db);
    expect(await db.customSets.count()).toBe(3);
    expect((await db.customSets.get('a'))?.name).toBe('Theirs, older');
  });

  it('merge: restoring the same backup twice adds nothing the second time', async () => {
    await fill(db, T0, T0);
    const file = await exportBackup(db);
    await restoreBackup(file, 'merge', db);
    await restoreBackup(file, 'merge', db);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.attempts.count()).toBe(1);
    expect(await db.mistakes.count()).toBe(1);
  });

  it('merge: an older copy of an item does not overwrite a newer one', async () => {
    await db.srsItems.put(item('x/0/read', T0 + DAY, 0.9));
    const file = await exportBackup(db);
    file.tables.srsItems = [item('x/0/read', T0, 0.1)];
    await restoreBackup(file, 'merge', db);
    expect((await db.srsItems.get('x/0/read'))?.lastAccuracy).toBe(0.9);
  });
});

describe('reloadStores', () => {
  it('reads the stores back from the app database', async () => {
    await appDb.settings.put({ id: 'lessons', state: { opened: { x: T0 } }, version: 1 });
    await appDb.srsItems.put(item('notes.treble/0/read', T0));
    await reloadStores();
    expect(useLessonStore.getState().opened).toEqual({ x: T0 });
    expect(useProgressStore.getState().items.has('notes.treble/0/read')).toBe(true);
    await Promise.all([appDb.settings.clear(), appDb.srsItems.clear()]);
  });

  it('resets the lesson and placement stores when their rows are gone', async () => {
    useLessonStore.setState({ opened: { x: T0 } });
    usePlacementStore.getState().record({ at: T0, placed: ['a'], stoppedAt: 2 });
    await appDb.settings.clear();
    await reloadStores();
    expect(useLessonStore.getState().opened).toEqual({});
    expect(usePlacementStore.getState()).toMatchObject({ last: null, placed: [] });
    await appDb.settings.clear();
  });
});

describe('backupIsDue', () => {
  it('only with progress, and never or over 30 days ago', () => {
    expect(backupIsDue(null, false, T0)).toBe(false);
    expect(backupIsDue(null, true, T0)).toBe(true);
    expect(backupIsDue(T0 - 10 * DAY, true, T0)).toBe(false);
    expect(backupIsDue(T0 - 31 * DAY, true, T0)).toBe(true);
  });
});
