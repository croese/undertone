import { describe, expect, it } from 'vitest';
import { TakeRecorder } from './takeRecorder';
import type { NoteEvent } from './types';

const on = (midi: number, time: number, velocity = 80): NoteEvent => ({
  type: 'noteOn',
  midi,
  velocity,
  time,
  source: 'midi',
});
const off = (midi: number, time: number): NoteEvent => ({
  type: 'noteOff',
  midi,
  time,
  source: 'midi',
});
const pedal = (down: boolean, time: number): NoteEvent => ({
  type: 'sustain',
  down,
  time,
  source: 'midi',
});

function record(events: NoteEvent[]): TakeRecorder {
  const r = new TakeRecorder();
  for (const e of events) r.add(e);
  return r;
}

describe('TakeRecorder', () => {
  it('starts the take at the first note and keeps the timing as played', () => {
    const r = record([on(60, 5000, 100), off(60, 5500), on(64, 5750), off(64, 6750)]);
    expect(r.notes()).toEqual([
      { midi: 60, start: 0, duration: 0.5, velocity: 100 },
      { midi: 64, start: 0.75, duration: 1, velocity: 80 },
    ]);
    expect(r.seconds).toBe(1.75);
    expect(r.noteCount).toBe(2);
  });

  it('holds notes released under the sustain pedal until it comes up', () => {
    const r = record([pedal(true, 0), on(60, 100), off(60, 200), on(64, 300), pedal(false, 1100)]);
    expect(r.notes(1500).map((n) => [n.midi, n.start, n.duration])).toEqual([
      [60, 0, 1],
      [64, 0.2, 1.2], // still held at "now"
    ]);
  });

  it('ends a pedalled note when the same key is struck again', () => {
    const r = record([pedal(true, 0), on(60, 0), off(60, 100), on(60, 500), off(60, 600)]);
    expect(r.notes().map((n) => [n.start, n.duration])).toEqual([
      [0, 0.5],
      [0.5, 0.1], // the second strike ends at the last event (pedal still down)
    ]);
  });

  it('ignores note-offs for notes it never saw and chord/sequence events', () => {
    const r = record([
      off(60, 0),
      { type: 'chord', midis: [60, 64], time: 0, source: 'midi' },
      { type: 'sequence', notes: [{ midi: 60, time: 0 }], source: 'midi' },
    ]);
    expect(r.isEmpty).toBe(true);
    expect(r.notes()).toEqual([]);
    expect(r.seconds).toBe(0);
  });

  it('gives very short notes a minimum length', () => {
    expect(record([on(60, 0), off(60, 0)]).notes()[0]?.duration).toBe(0.05);
  });
});
