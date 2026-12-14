/**
 * Backup and restore (M4): the whole IndexedDB database as one JSON file, so progress can move to
 * another browser or survive clearing site data.
 *
 * The file is versioned: `formatVersion` is this file layout, `dbVersion` the Dexie schema its rows
 * come from. A file from a newer schema is refused (this version of the app wouldn't understand its
 * rows); an older one is fine, because schema versions only ever add.
 *
 * Restoring either **replaces** everything here with the file, or **merges** the two:
 * - SRS items: per item, the copy reviewed most recently wins.
 * - Sessions: the same session (item, date, drill, mode, tier) is kept once. Its attempts and
 *   mistakes come along with new ids pointing at the new session id.
 * - Persisted store rows: this browser's settings and backup date stay; the opened-lessons maps are
 *   joined (earliest open wins), and so are the placement test's placed lessons (the later result wins);
 *   rows missing here are added.
 * - Custom sets (M4b): by id, the copy changed most recently wins.
 *
 * After a restore the caller reloads the stores (`reloadStores`).
 */
import { z } from 'zod';
import { useBackupStore } from './backupStore';
import {
  type AttemptRow,
  type CustomSetRow,
  db as defaultDb,
  type MistakeRow,
  type PersistedStoreRow,
  type SessionRow,
  type UndertoneDB,
} from './db';
import { useCustomSetStore } from './customSetStore';
import { useLessonStore } from './lessonStore';
import { usePlacementStore } from './placementStore';
import { useProgressStore } from './progressStore';
import { useSettingsStore } from './settingsStore';
import type { SrsItem } from '../srs/items';

export const BACKUP_FORMAT_VERSION = 1;

export interface BackupTables {
  settings: PersistedStoreRow[];
  srsItems: SrsItem[];
  sessions: SessionRow[];
  attempts: AttemptRow[];
  mistakes: MistakeRow[];
  /** M4b (Dexie v3). Files from before it have none. */
  customSets: CustomSetRow[];
}

export interface BackupFile {
  app: 'undertone';
  kind: 'backup';
  formatVersion: number;
  dbVersion: number;
  exportedAt: number;
  tables: BackupTables;
}

export type RestoreMode = 'replace' | 'merge';

const mode = z.enum(['read', 'write', 'play', 'hear']);
const rating = z.enum(['again', 'hard', 'good', 'easy']);
const id = z.number().int().optional();

const schema = z.object({
  app: z.literal('undertone'),
  kind: z.literal('backup'),
  formatVersion: z.number().int(),
  dbVersion: z.number().int(),
  exportedAt: z.number(),
  tables: z.object({
    settings: z.array(
      z.object({ id: z.string(), state: z.unknown(), version: z.number() }).loose(),
    ),
    srsItems: z.array(
      z
        .object({
          id: z.string(),
          drillId: z.string(),
          tier: z.number(),
          mode,
          card: z
            .object({ due: z.number(), lastReview: z.number().nullable(), reps: z.number() })
            .loose(),
          introducedAt: z.number(),
          lastAccuracy: z.number(),
          unlockedNext: z.boolean(),
        })
        .loose(),
    ),
    sessions: z.array(
      z
        .object({
          id,
          itemId: z.string(),
          drillId: z.string(),
          tier: z.number(),
          mode,
          total: z.number(),
          correct: z.number(),
          baseAccuracy: z.number(),
          rating,
          medianMs: z.number(),
          date: z.number(),
        })
        .loose(),
    ),
    attempts: z.array(
      z
        .object({
          id,
          sessionId: z.number().int(),
          drillId: z.string(),
          tier: z.number(),
          mode,
          questionId: z.string(),
          correct: z.boolean(),
          ms: z.number(),
          date: z.number(),
        })
        .loose(),
    ),
    mistakes: z.array(
      z
        .object({
          id,
          sessionId: z.number().int(),
          drillId: z.string(),
          tier: z.number(),
          mode,
          topic: z.string(),
          expected: z.string(),
          given: z.string(),
          date: z.number(),
        })
        .loose(),
    ),
    customSets: z
      .array(
        z
          .object({
            id: z.string(),
            name: z.string(),
            questions: z.number().int(),
            entries: z.array(z.object({ drillId: z.string(), tier: z.number().int(), mode })),
            createdAt: z.number(),
            updatedAt: z.number(),
          })
          .loose(),
      )
      .default([]),
  }),
});

export class BackupError extends Error {}

/** Every table, as a backup file object. */
export async function exportBackup(
  db: UndertoneDB = defaultDb,
  now = Date.now(),
): Promise<BackupFile> {
  const tables = db.tables.map((t) => t.name);
  return db.transaction('r', tables, async () => ({
    app: 'undertone' as const,
    kind: 'backup' as const,
    formatVersion: BACKUP_FORMAT_VERSION,
    dbVersion: db.verno,
    exportedAt: now,
    tables: {
      settings: await db.settings.toArray(),
      srsItems: await db.srsItems.toArray(),
      sessions: await db.sessions.toArray(),
      attempts: await db.attempts.toArray(),
      mistakes: await db.mistakes.toArray(),
      customSets: await db.customSets.toArray(),
    },
  }));
}

/** File name for a backup made at `at`, e.g. "undertone-backup-2026-12-13.json". */
export function backupFileName(at: number): string {
  return `undertone-backup-${new Date(at).toISOString().slice(0, 10)}.json`;
}

/** Read and check a backup file's text. Throws a BackupError with a message for the user. */
export function parseBackup(text: string, db: UndertoneDB = defaultDb): BackupFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('This file isn’t a backup: it isn’t valid JSON.');
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const app = (json as { app?: unknown } | null)?.app;
    throw new BackupError(
      app === 'undertone'
        ? 'This backup file is damaged or incomplete.'
        : 'This file isn’t an Undertone backup.',
    );
  }
  const file = result.data as unknown as BackupFile;
  if (file.formatVersion > BACKUP_FORMAT_VERSION || file.dbVersion > db.verno) {
    throw new BackupError(
      'This backup comes from a newer version of Undertone. Update the app, then restore it.',
    );
  }
  return file;
}

/** What a backup holds, for the confirmation message. */
export function describeBackup(file: BackupFile): { sessions: number; items: number } {
  return { sessions: file.tables.sessions.length, items: file.tables.srsItems.length };
}

const sessionKey = (s: SessionRow) => [s.itemId, s.date, s.drillId, s.mode, s.tier].join('|');

/** Settings rows that belong to this browser and are kept on merge. */
const LOCAL_ROWS = new Set(['settings', 'backup']);

function mergeSettingsRow(
  current: PersistedStoreRow | undefined,
  incoming: PersistedStoreRow,
): PersistedStoreRow | null {
  if (!current) return incoming;
  if (incoming.id === 'placement') return mergePlacementRow(current, incoming);
  if (incoming.id !== 'lessons') return null; // keep ours
  const ours = (current.state as { opened?: Record<string, number> } | null)?.opened ?? {};
  const theirs = (incoming.state as { opened?: Record<string, number> } | null)?.opened ?? {};
  const opened: Record<string, number> = { ...ours };
  for (const [lesson, at] of Object.entries(theirs)) {
    if (typeof at !== 'number') continue;
    const mine = opened[lesson];
    opened[lesson] = mine === undefined ? at : Math.min(mine, at);
  }
  return { ...current, state: { ...(current.state as object), opened } };
}

interface PlacementRowState {
  last?: { at?: unknown } | null;
  placed?: unknown;
}

function mergePlacementRow(
  current: PersistedStoreRow,
  incoming: PersistedStoreRow,
): PersistedStoreRow {
  const ours = (current.state ?? {}) as PlacementRowState;
  const theirs = (incoming.state ?? {}) as PlacementRowState;
  const strings = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const at = (s: PlacementRowState) => (typeof s.last?.at === 'number' ? s.last.at : -1);
  const placed = [...new Set([...strings(ours.placed), ...strings(theirs.placed)])];
  const last = at(theirs) > at(ours) ? theirs.last : (ours.last ?? null);
  return { ...current, state: { ...(current.state as object), last, placed } };
}

/** Write a checked backup into the database. One transaction: it all happens or none of it does. */
export async function restoreBackup(
  file: BackupFile,
  restoreMode: RestoreMode,
  db: UndertoneDB = defaultDb,
): Promise<void> {
  const { tables } = file;
  await db.transaction('rw', db.tables, async () => {
    if (restoreMode === 'replace') {
      await Promise.all(db.tables.map((t) => t.clear()));
      await db.settings.bulkAdd(tables.settings);
      await db.srsItems.bulkAdd(tables.srsItems);
      await db.sessions.bulkAdd(tables.sessions);
      await db.attempts.bulkAdd(tables.attempts);
      await db.mistakes.bulkAdd(tables.mistakes);
      await db.customSets.bulkAdd(tables.customSets);
      return;
    }

    for (const set of tables.customSets) {
      const mine = await db.customSets.get(set.id);
      if (!mine || set.updatedAt > mine.updatedAt) await db.customSets.put(set);
    }

    for (const row of tables.settings) {
      if (LOCAL_ROWS.has(row.id) && (await db.settings.get(row.id))) continue;
      const merged = mergeSettingsRow(await db.settings.get(row.id), row);
      if (merged) await db.settings.put(merged);
    }

    for (const item of tables.srsItems) {
      const mine = await db.srsItems.get(item.id);
      const newer = (item.card.lastReview ?? -1) > (mine?.card.lastReview ?? -1);
      if (!mine || newer) await db.srsItems.put(item);
    }

    const existing = new Set((await db.sessions.toArray()).map(sessionKey));
    const newIds = new Map<number, number>();
    for (const session of tables.sessions) {
      const key = sessionKey(session);
      if (existing.has(key)) continue;
      existing.add(key);
      const { id: oldId, ...rest } = session;
      const newId = await db.sessions.add(rest);
      if (oldId !== undefined && newId !== undefined) newIds.set(oldId, newId);
    }
    const remap = <T extends { id?: number; sessionId: number }>(rows: T[]) =>
      rows.flatMap((row) => {
        const sessionId = newIds.get(row.sessionId);
        if (sessionId === undefined) return [];
        const copy = { ...row, sessionId };
        delete copy.id;
        return [copy];
      });
    await db.attempts.bulkAdd(remap(tables.attempts));
    await db.mistakes.bulkAdd(remap(tables.mistakes));
  });
}

/** Load the stores again from the database after a restore. */
export async function reloadStores(): Promise<void> {
  await Promise.all([
    useSettingsStore.persist.rehydrate(),
    useLessonStore.persist.rehydrate(),
    usePlacementStore.persist.rehydrate(),
    useBackupStore.persist.rehydrate(),
  ]);
  // Rehydrating keeps the in-memory state when a row is missing (a replace from a backup without it).
  if (!(await defaultDb.settings.get('lessons'))) {
    useLessonStore.setState(useLessonStore.getInitialState(), true);
  }
  if (!(await defaultDb.settings.get('placement'))) {
    usePlacementStore.setState(usePlacementStore.getInitialState(), true);
  }
  await Promise.all([useProgressStore.getState().load(), useCustomSetStore.getState().load()]);
}

/** Show the "back up your progress" reminder: there is progress, and no backup for this long. */
export const BACKUP_REMINDER_DAYS = 30;

export function backupIsDue(
  lastBackupAt: number | null,
  hasProgress: boolean,
  now = Date.now(),
): boolean {
  if (!hasProgress) return false;
  return lastBackupAt === null || now - lastBackupAt > BACKUP_REMINDER_DAYS * 86_400_000;
}
