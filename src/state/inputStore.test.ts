import { EVENT_LOG_SIZE, useInputStore } from './inputStore';

describe('inputStore', () => {
  beforeEach(() => {
    useInputStore.getState().clearLog();
  });

  it('logs events newest first and caps the log', () => {
    const { logEvent } = useInputStore.getState();
    for (let i = 0; i < EVENT_LOG_SIZE + 5; i++) {
      logEvent({ type: 'noteOn', midi: 60 + (i % 12), velocity: 90, time: i, source: 'midi' });
    }
    const log = useInputStore.getState().log;
    expect(log).toHaveLength(EVENT_LOG_SIZE);
    expect(log[0]?.event).toMatchObject({ time: EVENT_LOG_SIZE + 4 });
  });

  it('remembers the last chord and sequence', () => {
    const { logEvent } = useInputStore.getState();
    logEvent({ type: 'chord', midis: [60, 64, 67], time: 0, source: 'onscreen' });
    logEvent({ type: 'sequence', notes: [{ midi: 60, time: 0 }], source: 'qwerty' });
    expect(useInputStore.getState()).toMatchObject({ lastChord: [60, 64, 67], lastSequence: [60] });
  });
});
