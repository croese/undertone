/**
 * Spaced-repetition scheduling behind a small interface (PLAN §2: ts-fsrs, swappable).
 *
 * FSRS ("Free Spaced Repetition Scheduler") models each item's memory with a *stability* (days until
 * recall drops to 90%) and a *difficulty*, and picks the next due date from them and a 1–4 rating.
 * Here one review = one drill session, so FSRS's minute-scale "learning steps" for flash cards are off,
 * and the FSRS-6 model is used: it schedules in whole days (FSRS-7's fast trace brought a failed-then-
 * passed session back the same day). DECISIONS.md, M2.
 *
 * Cards are stored as plain data with times in epoch milliseconds, so they go into IndexedDB as-is and
 * the rest of the app never sees ts-fsrs types.
 */
import { DefaultScheduler, type DefaultSchedulerCard, type Grade, Rating } from 'ts-fsrs';

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface SrsCard {
  due: number;
  lastReview: number | null;
  stability: number;
  difficulty: number;
  /** 0 new, 1 learning, 2 review, 3 relearning (ts-fsrs `State`). */
  state: number;
  scheduleStatus: string;
  scheduledDays: number;
  learningStep: number;
  reps: number;
  lapses: number;
  cardId: string | number;
}

export interface Scheduler {
  newCard(now: number): SrsCard;
  review(card: SrsCard, rating: SrsRating, now: number): SrsCard;
}

const GRADES: Record<SrsRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

type LibCard = DefaultSchedulerCard<'FSRS-6'>;

function fromLib(c: LibCard): SrsCard {
  return {
    due: c.dueAt.getTime(),
    lastReview: c.lastReviewAt ? c.lastReviewAt.getTime() : null,
    stability: c.stability,
    difficulty: c.difficulty,
    state: c.state,
    scheduleStatus: c.scheduleStatus,
    scheduledDays: c.scheduledDays,
    learningStep: c.learningStep,
    reps: c.reps,
    lapses: c.lapses,
    cardId: c.cardId,
  };
}

function toLib(c: SrsCard): LibCard {
  return {
    dueAt: new Date(c.due),
    lastReviewAt: c.lastReview === null ? null : new Date(c.lastReview),
    stability: c.stability,
    difficulty: c.difficulty,
    state: c.state,
    scheduleStatus: c.scheduleStatus,
    scheduledDays: c.scheduledDays,
    learningStep: c.learningStep,
    reps: c.reps,
    lapses: c.lapses,
    cardId: c.cardId,
  } as LibCard;
}

/**
 * ts-fsrs builds its scheduler asynchronously. `fuzz` spreads due dates a little so items learned
 * together don't all come due on the same day.
 */
export async function createFsrsScheduler({ fuzz = true } = {}): Promise<Scheduler> {
  const s = await DefaultScheduler({
    version: 'FSRS-6',
    enableShortTerm: false,
    enableFuzz: fuzz,
    maximumInterval: 365,
  });
  return {
    newCard: (now) => fromLib(s.newCard({ now: new Date(now) })),
    review: (card, rating, now) =>
      fromLib(s.review({ card: toLib(card), now: new Date(now), grade: GRADES[rating] }).card),
  };
}
