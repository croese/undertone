/**
 * Custom practice sets (M4b; PLAN §6 "Custom practice sets", DECISIONS "M4b decisions"): the pure parts.
 *
 * A set is a name, a block length and a list of entries, each one drill tier in one mode. It runs like
 * Practice today: one block per entry, each graded into its own SRS item.
 *
 * Sets move between browsers as a JSON file:
 * `{ app: 'undertone', kind: 'customSets', formatVersion: 1, exportedAt, sets: [...] }`. Reading one checks
 * it with zod, then drops entries this version of the app doesn't have (an unknown drill, level or mode),
 * and sets left with no entries. Ids are kept, so importing a set again updates it.
 */
import { z } from 'zod';
import type { Drill } from '../../../exercises/framework/drill';
import type { PracticeBlock } from '../../../srs/practice';
import type { CustomSetEntry, CustomSetRow } from '../../../state/db';

export const SET_FORMAT_VERSION = 1;
export const QUESTION_CHOICES = [5, 8, 10, 15] as const;
export const DEFAULT_QUESTIONS = 8;
export const MAX_ENTRIES = 40;
export const MAX_NAME = 80;

export class SetFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SetFileError';
  }
}

/** Does this version of the app have the entry's drill, level and mode? */
export function entryIsValid(entry: CustomSetEntry, drills: readonly Drill[]): boolean {
  const drill = drills.find((d) => d.id === entry.drillId);
  return (
    drill !== undefined &&
    Number.isInteger(entry.tier) &&
    entry.tier >= 0 &&
    entry.tier < drill.tiers.length &&
    drill.modes.includes(entry.mode)
  );
}

export function sameEntry(a: CustomSetEntry, b: CustomSetEntry): boolean {
  return a.drillId === b.drillId && a.tier === b.tier && a.mode === b.mode;
}

/** A set's blocks, for the block runner. Entries the app no longer has are skipped. */
export function blocksOf(set: CustomSetRow, drills: readonly Drill[]): PracticeBlock[] {
  return set.entries
    .filter((e) => entryIsValid(e, drills))
    .map((e) => ({ ...e, reason: 'new' as const, questions: set.questions }));
}

/** A set as saved: name trimmed and cut to MAX_NAME, entries deduplicated and capped. */
export function normalizeSet(set: CustomSetRow): CustomSetRow {
  const entries: CustomSetEntry[] = [];
  for (const e of set.entries) {
    if (!entries.some((x) => sameEntry(x, e))) entries.push(e);
  }
  return {
    ...set,
    name: set.name.trim().slice(0, MAX_NAME),
    entries: entries.slice(0, MAX_ENTRIES),
  };
}

export function exportSets(sets: readonly CustomSetRow[], now = Date.now()): string {
  return JSON.stringify(
    {
      app: 'undertone',
      kind: 'customSets',
      formatVersion: SET_FORMAT_VERSION,
      exportedAt: now,
      sets,
    },
    null,
    2,
  );
}

export function setFileName(sets: readonly CustomSetRow[], now = Date.now()): string {
  const date = new Date(now).toISOString().slice(0, 10);
  const only = sets.length === 1 ? sets[0] : undefined;
  const slug = only
    ? only.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    : 'sets';
  return `undertone-${slug || 'set'}-${date}.json`;
}

const entrySchema = z.object({
  drillId: z.string(),
  tier: z.number().int(),
  mode: z.enum(['read', 'write', 'play', 'hear']),
});

const fileSchema = z.object({
  app: z.literal('undertone'),
  kind: z.literal('customSets'),
  formatVersion: z.number().int(),
  sets: z.array(
    z.object({
      id: z.string().min(1).max(100),
      name: z.string().trim().min(1),
      questions: z.number().int().min(1).max(50),
      entries: z.array(entrySchema),
      createdAt: z.number().optional(),
      updatedAt: z.number().optional(),
    }),
  ),
});

export interface ParsedSets {
  sets: CustomSetRow[];
  /** Entries left out because this version of the app doesn't have them. */
  droppedEntries: number;
}

export function parseSetsFile(
  text: string,
  drills: readonly Drill[],
  now = Date.now(),
): ParsedSets {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SetFileError('This isn’t a JSON file.');
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new SetFileError('This isn’t an Undertone practice-sets file, or it’s damaged.');
  }
  if (parsed.data.formatVersion > SET_FORMAT_VERSION) {
    throw new SetFileError(
      'This file comes from a newer version of Undertone. Update the app first.',
    );
  }
  let droppedEntries = 0;
  const sets: CustomSetRow[] = [];
  for (const s of parsed.data.sets) {
    const entries = s.entries.filter((e) => entryIsValid(e, drills));
    droppedEntries += s.entries.length - entries.length;
    if (entries.length === 0) continue;
    sets.push(
      normalizeSet({
        id: s.id,
        name: s.name,
        questions: Math.min(s.questions, Math.max(...QUESTION_CHOICES)),
        entries,
        createdAt: s.createdAt ?? now,
        updatedAt: s.updatedAt ?? now,
      }),
    );
  }
  if (sets.length === 0)
    throw new SetFileError('There are no sets in this file that this app can run.');
  return { sets, droppedEntries };
}
