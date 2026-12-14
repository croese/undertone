import { DRILLS } from '../exercises/drills';
import {
  answerQuestion,
  nextQuestion,
  startSession,
  type SessionState,
} from '../exercises/framework/session';
import { createFsrsScheduler } from '../srs/scheduler';
import { findWeakSpots, LOOKBACK_MS, weakSpotKey } from '../srs/weakSpots';
import { DAY, T0 } from '../test/srsFixtures';
import { db } from './db';
import { useProgressStore } from './progressStore';

const drill = DRILLS.find((d) => d.id === 'intervals.seconds-thirds');

function playSession(rightCount: number, length = 4): SessionState {
  if (!drill) throw new Error('missing drill');
  let s = startSession({ drill, tier: 0, mode: 'read', length, seed: 3 });
  for (let i = 0; i < length; i++) {
    const answer =
      i < rightCount ? drill.generator.solve(s.current) : { kind: 'choice' as const, id: 'P8' };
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
      mistakes: [],
      focusSessions: [],
      lessonRecords: [],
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

  it('keeps mistakes in memory for the weak spots, and loads recent ones', async () => {
    await useProgressStore.getState().recordSession(playSession(3), T0);
    expect(useProgressStore.getState().mistakes).toEqual([
      expect.objectContaining({ topic: 'interval', given: 'P8', mode: 'read', date: T0 }),
    ]);
    // An old mistake isn't loaded; a recent one is.
    await db.mistakes.add({
      sessionId: 0,
      drillId: 'x',
      tier: 0,
      mode: 'hear',
      topic: 'interval',
      expected: 'm3',
      given: 'M3',
      date: T0 - LOOKBACK_MS - DAY,
    });
    useProgressStore.setState({ mistakes: [] });
    await useProgressStore.getState().load(T0 + DAY);
    expect(useProgressStore.getState().mistakes.map((m) => m.given)).toEqual(['P8']);
  });

  it('saves a targeted session without an SRS item, and a good one clears the weak spot', async () => {
    await useProgressStore.getState().recordSession(playSession(3), T0);
    const [spot] = findWeakSpots(useProgressStore.getState().mistakes, [], T0);
    expect(spot).toBeDefined();
    const key = spot?.key ?? '';
    expect(key).toBe(weakSpotKey(spot?.topic ?? '', ...(spot?.pair ?? ['', ''])));
    const items = await db.srsItems.count();

    await useProgressStore.getState().recordFocusSession(playSession(4), key, T0 + DAY);
    expect(await db.srsItems.count()).toBe(items);
    const saved = await db.sessions.where('itemId').equals(`weak:${key}`).toArray();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ baseAccuracy: 1, rating: 'easy' });
    const { mistakes, focusSessions } = useProgressStore.getState();
    expect(focusSessions).toEqual([{ key, accuracy: 1, date: T0 + DAY }]);
    expect(findWeakSpots(mistakes, focusSessions, T0 + DAY)).toEqual([]);

    // And it survives a reload.
    useProgressStore.setState({ mistakes: [], focusSessions: [] });
    await useProgressStore.getState().load(T0 + DAY);
    expect(useProgressStore.getState().focusSessions).toEqual([
      { key, accuracy: 1, date: T0 + DAY },
    ]);
  });

  it('saves a lesson try-it without an SRS item, keeps its mistakes, and loads it back', async () => {
    await useProgressStore
      .getState()
      .recordLessonSession(playSession(3), 'identifying-intervals', T0);
    expect(await db.srsItems.count()).toBe(0);
    const saved = await db.sessions
      .where('itemId')
      .equals('lesson:identifying-intervals')
      .toArray();
    expect(saved).toHaveLength(1);
    const state = useProgressStore.getState();
    expect(state.lessonRecords).toEqual([
      { lessonId: 'identifying-intervals', accuracy: 0.75, date: T0 },
    ]);
    expect(state.mistakes).toHaveLength(1);

    useProgressStore.setState({ lessonRecords: [] });
    await useProgressStore.getState().load(T0);
    expect(useProgressStore.getState().lessonRecords).toEqual([
      { lessonId: 'identifying-intervals', accuracy: 0.75, date: T0 },
    ]);
    // Lesson sessions aren't targeted (weak-spot) sessions.
    expect(useProgressStore.getState().focusSessions).toEqual([]);
  });

  it('seeds placed-out items three weeks out, leaving practised ones alone', async () => {
    const practised = await useProgressStore.getState().recordSession(playSession(4), T0);
    const added = await useProgressStore.getState().recordPlacement(
      [
        { drillId: 'intervals.seconds-thirds', tier: 0, mode: 'read' },
        { drillId: 'notes.treble', tier: 1, mode: 'hear' },
      ],
      T0 + DAY,
    );
    expect(added).toBe(1);
    const items = useProgressStore.getState().items;
    expect(items.get(practised.item.id)).toEqual(practised.item);
    const placed = items.get('notes.treble/1/hear');
    expect(placed?.card.lastReview).toBe(T0 + DAY);
    expect(placed?.card.scheduledDays).toBeGreaterThanOrEqual(21);
    expect(await db.srsItems.get('notes.treble/1/hear')).toEqual(placed);
  });
});
