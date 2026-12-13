/**
 * Reads and writes progress in IndexedDB (ARCHITECTURE §5). The progress store calls this; nothing
 * else touches the progress tables directly.
 */
import type { QuestionRecord, SessionSummary } from '../exercises/framework/session';
import { ratingFor, type SessionOutcome, type SrsItem } from '../srs/items';
import type { FocusRecord, MistakeRecord } from '../srs/weakSpots';
import { db, type UndertoneDB } from './db';

/**
 * Targeted (weak-spot) sessions are saved like any session but with this item-id prefix and no SRS item:
 * they're practice-only (DECISIONS.md "M3 decisions"), so no schema change is needed.
 */
export const FOCUS_PREFIX = 'weak:';

export async function loadItems(database: UndertoneDB = db): Promise<SrsItem[]> {
  return database.srsItems.toArray();
}

/** Mistakes since `since` (ms), oldest first, and every targeted session, for the weak spots. */
export async function loadWeakSpotData(
  since: number,
  database: UndertoneDB = db,
): Promise<{ mistakes: MistakeRecord[]; focus: FocusRecord[] }> {
  const rows = await database.mistakes.where('date').aboveOrEqual(since).sortBy('date');
  const sessions = await database.sessions.where('itemId').startsWith(FOCUS_PREFIX).toArray();
  return {
    mistakes: rows.map(({ drillId, tier, mode, topic, expected, given, date }) => ({
      drillId,
      tier,
      mode,
      topic,
      expected,
      given,
      date,
    })),
    focus: sessions.map((r) => ({
      key: r.itemId.slice(FOCUS_PREFIX.length),
      accuracy: r.baseAccuracy,
      date: r.date,
    })),
  };
}

/** The mistakes a session's answers logged, as saved. */
export function mistakesOf(
  summary: SessionSummary,
  records: readonly QuestionRecord[],
  now: number,
): MistakeRecord[] {
  return records.flatMap((r) =>
    r.result.confusion
      ? [
          {
            drillId: summary.drillId,
            tier: r.tier,
            mode: summary.mode,
            topic: r.result.confusion.topic,
            expected: r.result.confusion.expected,
            given: r.result.confusion.given,
            date: now,
          },
        ]
      : [],
  );
}

/** Save a finished session in one transaction: the item, the session, its attempts and mistakes. */
export async function saveSession(
  outcome: SessionOutcome,
  summary: SessionSummary,
  records: readonly QuestionRecord[],
  now: number,
  database: UndertoneDB = db,
): Promise<number> {
  return database.transaction(
    'rw',
    [database.srsItems, database.sessions, database.attempts, database.mistakes],
    async () => {
      await database.srsItems.put(outcome.item);
      return addSession(database, outcome.item.id, outcome.rating, summary, records, now);
    },
  );
}

/**
 * Save a targeted (weak-spot) session: the session, attempts and mistakes, but no SRS item. `key` is the
 * weak spot's key (srs/weakSpots.ts); the session's accuracy decides whether it clears it.
 */
export async function saveFocusSession(
  key: string,
  summary: SessionSummary,
  records: readonly QuestionRecord[],
  now: number,
  database: UndertoneDB = db,
): Promise<number> {
  return database.transaction(
    'rw',
    [database.sessions, database.attempts, database.mistakes],
    async () =>
      addSession(
        database,
        FOCUS_PREFIX + key,
        ratingFor(summary.baseAccuracy),
        summary,
        records,
        now,
      ),
  );
}

/** Inside a transaction: the session row, then its attempts and mistakes. */
async function addSession(
  database: UndertoneDB,
  itemId: string,
  rating: SessionOutcome['rating'],
  summary: SessionSummary,
  records: readonly QuestionRecord[],
  now: number,
): Promise<number> {
  const { drillId, mode } = summary;
  const sessionId = (await database.sessions.add({
    itemId,
    drillId,
    tier: summary.tier,
    mode,
    total: summary.total,
    correct: summary.correct,
    baseAccuracy: summary.baseAccuracy,
    rating,
    medianMs: summary.medianMs,
    date: now,
  })) as number;
  await database.attempts.bulkAdd(
    records.map((r) => ({
      sessionId,
      drillId,
      tier: r.tier,
      mode,
      questionId: r.question.id,
      correct: r.result.correct,
      ms: Math.round(r.ms),
      date: now,
    })),
  );
  const mistakes = mistakesOf(summary, records, now);
  if (mistakes.length > 0) {
    await database.mistakes.bulkAdd(mistakes.map((m) => ({ sessionId, ...m })));
  }
  return sessionId;
}
