/**
 * Reads and writes progress in IndexedDB (ARCHITECTURE §5). The progress store calls this; nothing
 * else touches the progress tables directly.
 */
import type { QuestionRecord, SessionSummary } from '../exercises/framework/session';
import type { SessionOutcome, SrsItem } from '../srs/items';
import { db, type UndertoneDB } from './db';

export async function loadItems(database: UndertoneDB = db): Promise<SrsItem[]> {
  return database.srsItems.toArray();
}

/** Save a finished session in one transaction: the item, the session, its attempts and mistakes. */
export async function saveSession(
  outcome: SessionOutcome,
  summary: SessionSummary,
  records: readonly QuestionRecord[],
  now: number,
  database: UndertoneDB = db,
): Promise<number> {
  const { drillId, tier, mode } = summary;
  return database.transaction(
    'rw',
    [database.srsItems, database.sessions, database.attempts, database.mistakes],
    async () => {
      await database.srsItems.put(outcome.item);
      const sessionId = (await database.sessions.add({
        itemId: outcome.item.id,
        drillId,
        tier,
        mode,
        total: summary.total,
        correct: summary.correct,
        baseAccuracy: summary.baseAccuracy,
        rating: outcome.rating,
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
      const mistakes = records.flatMap((r) =>
        r.result.confusion ? [{ ...r.result.confusion, tier: r.tier }] : [],
      );
      if (mistakes.length > 0) {
        await database.mistakes.bulkAdd(
          mistakes.map((m) => ({
            sessionId,
            drillId,
            tier: m.tier,
            mode,
            topic: m.topic,
            expected: m.expected,
            given: m.given,
            date: now,
          })),
        );
      }
      return sessionId;
    },
  );
}
