import { DRILLS } from '../exercises/drills';
import {
  answerQuestion,
  nextQuestion,
  startSession,
  type SessionState,
} from '../exercises/framework/session';
import { createFsrsScheduler } from '../srs/scheduler';
import { correctIntervalAnswer } from '../test/intervalAnswers';
import { DAY, T0 } from '../test/srsFixtures';
import { db } from './db';
import { useProgressStore } from './progressStore';

const drill = DRILLS.find((d) => d.id === 'intervals.seconds-thirds');

function playSession(rightCount: number, length = 4): SessionState {
  if (!drill) throw new Error('missing drill');
  let s = startSession({ drill, tier: 0, mode: 'read', length, seed: 3 });
  for (let i = 0; i < length; i++) {
    const answer =
      i < rightCount ? correctIntervalAnswer(s.current) : { kind: 'choice' as const, id: 'P8' };
    s = nextQuestion(answerQuestion(s, answer, 1500));
  }
  return s;
}

describe('progressStore', () => {
  beforeEach(async () => {
    await Promise.all([
      db.srsItems.clear(),
      db.sessions.clear(),
      db.attempts.clear(),
      db.mistakes.clear(),
    ]);
    useProgressStore.setState({
      loaded: false,
      items: new Map(),
      scheduler: createFsrsScheduler({ fuzz: false }),
    });
  });

  it('saves a session: item, session row, attempts and mistakes', async () => {
    const outcome = await useProgressStore.getState().recordSession(playSession(3), T0);
    expect(outcome.rating).toBe('hard'); // 3 of 4 = 75%
    expect(outcome.item.id).toBe('intervals.seconds-thirds/0/read');
    expect(outcome.item.card.due).toBeGreaterThan(T0 + DAY / 2);
    expect(useProgressStore.getState().items.get(outcome.item.id)).toEqual(outcome.item);

    expect(await db.srsItems.get(outcome.item.id)).toEqual(outcome.item);
    const sessions = await db.sessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ total: 4, correct: 3, rating: 'hard', date: T0 });
    const attempts = await db.attempts.toArray();
    expect(attempts.map((a) => a.correct)).toEqual([true, true, true, false]);
    expect(attempts.every((a) => a.sessionId === sessions[0]?.id && a.ms === 1500)).toBe(true);
    const mistakes = await db.mistakes.toArray();
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({ topic: 'interval', given: 'P8', mode: 'read' });
  });

  it('loads saved items and builds on them', async () => {
    const first = await useProgressStore.getState().recordSession(playSession(4), T0);
    useProgressStore.setState({ loaded: false, items: new Map() });
    await useProgressStore.getState().load();
    expect(useProgressStore.getState()).toMatchObject({ loaded: true });
    expect(useProgressStore.getState().items.get(first.item.id)).toEqual(first.item);

    const second = await useProgressStore
      .getState()
      .recordSession(playSession(4), first.item.card.due);
    expect(second.item.card.reps).toBe(2);
    expect(second.item.introducedAt).toBe(T0);
    expect(await db.sessions.count()).toBe(2);
  });

  it('creates the real scheduler on first use', async () => {
    useProgressStore.setState({ scheduler: null });
    await useProgressStore.getState().recordSession(playSession(4), T0);
    expect(useProgressStore.getState().scheduler).not.toBeNull();
  });
});
