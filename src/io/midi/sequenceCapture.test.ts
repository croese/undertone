import { manualTimers } from '../../test/manualTimers';
import { SequenceCapture, type SequenceNote } from './sequenceCapture';

function setup(gap = 1000) {
  const timers = manualTimers();
  const out: SequenceNote[][] = [];
  const cap = new SequenceCapture((n) => out.push(n), timers, gap);
  return { timers, out, cap };
}

describe('SequenceCapture', () => {
  it('emits ordered notes after a pause with nothing held', () => {
    const { cap, out, timers } = setup();
    cap.noteOn(60, 0);
    cap.noteOff();
    timers.advance(200);
    cap.noteOn(62, 200);
    cap.noteOff();
    timers.advance(999);
    expect(out).toEqual([]);
    timers.advance(1);
    expect(out).toEqual([
      [
        { midi: 60, time: 0 },
        { midi: 62, time: 200 },
      ],
    ]);
  });

  it('does not end while a note is held', () => {
    const { cap, out, timers } = setup();
    cap.noteOn(60, 0);
    timers.advance(5000);
    expect(out).toEqual([]);
    cap.noteOff();
    timers.advance(1000);
    expect(out).toHaveLength(1);
  });

  it('flush emits immediately and is a no-op when empty', () => {
    const { cap, out } = setup();
    cap.flush();
    expect(out).toEqual([]);
    cap.noteOn(60, 5);
    cap.flush();
    expect(out).toEqual([[{ midi: 60, time: 5 }]]);
  });

  it('setGap changes the pause length; reset discards', () => {
    const { cap, out, timers } = setup();
    cap.setGap(100);
    cap.noteOn(60, 0);
    cap.noteOff();
    timers.advance(100);
    expect(out).toHaveLength(1);
    cap.noteOn(61, 0);
    cap.noteOff();
    cap.reset();
    timers.advance(1000);
    expect(out).toHaveLength(1);
  });
});
