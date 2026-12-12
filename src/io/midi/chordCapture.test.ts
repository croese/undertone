import { manualTimers } from '../../test/manualTimers';
import { ChordCapture } from './chordCapture';

function setup(mode: 'release' | 'hold', holdMs = 300) {
  const timers = manualTimers();
  const chords: number[][] = [];
  const cap = new ChordCapture((m) => chords.push(m), { mode, holdMs }, timers);
  return { timers, chords, cap };
}

describe('ChordCapture: on release', () => {
  it('submits the whole gesture when all keys are released', () => {
    const { cap, chords } = setup('release');
    cap.noteOn(67);
    cap.noteOn(60);
    cap.noteOn(64);
    cap.noteOff(60);
    expect(chords).toEqual([]);
    cap.noteOff(64);
    cap.noteOff(67);
    expect(chords).toEqual([[60, 64, 67]]);
  });

  it('includes keys pressed and released during the gesture (rolled chords)', () => {
    const { cap, chords } = setup('release');
    cap.noteOn(60);
    cap.noteOn(64);
    cap.noteOff(60);
    cap.noteOn(67);
    cap.noteOff(64);
    cap.noteOff(67);
    expect(chords).toEqual([[60, 64, 67]]);
  });

  it('starts a fresh gesture after submitting', () => {
    const { cap, chords } = setup('release');
    cap.noteOn(60);
    cap.noteOff(60);
    cap.noteOn(62);
    cap.noteOff(62);
    expect(chords).toEqual([[60], [62]]);
  });

  it('ignores note-offs for unknown keys', () => {
    const { cap, chords } = setup('release');
    cap.noteOff(60);
    expect(chords).toEqual([]);
  });
});

describe('ChordCapture: on hold', () => {
  it('submits once the same set is held for holdMs', () => {
    const { cap, chords, timers } = setup('hold', 300);
    cap.noteOn(60);
    timers.advance(30); // within the ~60 ms "simultaneous" window
    cap.noteOn(64);
    cap.noteOn(67);
    timers.advance(299);
    expect(chords).toEqual([]);
    timers.advance(1);
    expect(chords).toEqual([[60, 64, 67]]);
  });

  it('does not submit the same chord twice while held', () => {
    const { cap, chords, timers } = setup('hold');
    cap.noteOn(60);
    timers.advance(1000);
    expect(chords).toEqual([[60]]);
    timers.advance(1000);
    expect(chords).toEqual([[60]]);
  });

  it('adding a note submits the bigger chord; lifting fingers does not submit', () => {
    const { cap, chords, timers } = setup('hold');
    cap.noteOn(60);
    cap.noteOn(64);
    timers.advance(300);
    cap.noteOn(67);
    timers.advance(300);
    cap.noteOff(67);
    timers.advance(300);
    cap.noteOff(64);
    cap.noteOff(60);
    timers.advance(300);
    expect(chords).toEqual([
      [60, 64],
      [60, 64, 67],
    ]);
  });

  it('allows the same chord again after a full release', () => {
    const { cap, chords, timers } = setup('hold');
    cap.noteOn(60);
    timers.advance(300);
    cap.noteOff(60);
    cap.noteOn(60);
    timers.advance(300);
    expect(chords).toEqual([[60], [60]]);
  });

  it('releasing before holdMs cancels the submit', () => {
    const { cap, chords, timers } = setup('hold');
    cap.noteOn(60);
    timers.advance(100);
    cap.noteOff(60);
    timers.advance(1000);
    expect(chords).toEqual([]);
  });

  it('configure switches mode and clears state', () => {
    const { cap, chords, timers } = setup('hold');
    cap.noteOn(60);
    cap.configure({ mode: 'release', holdMs: 300 });
    timers.advance(1000);
    expect(chords).toEqual([]);
    cap.noteOn(62);
    cap.noteOff(62);
    expect(chords).toEqual([[62]]);
  });
});
