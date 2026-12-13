/**
 * Records what's played (from the note-event stream) as timed notes, for the Sandbox recorder's MIDI
 * export (PLAN §9 M3). Times are kept as played (no quantising); the take starts at the first note, so
 * pressing Record and waiting doesn't leave silence at the start of the file.
 *
 * The sustain pedal is applied: a key released while the pedal is down keeps sounding until the pedal
 * comes up (or the same key is struck again), as on a piano. Pure: fed events, no timers.
 */
import type { MidiFileNote } from './midiFile';
import type { NoteEvent } from './types';

interface Open {
  start: number;
  velocity: number;
  /** The key is up but the pedal holds the note. */
  pedalled: boolean;
}

export class TakeRecorder {
  private readonly open = new Map<number, Open>();
  private readonly done: { midi: number; start: number; end: number; velocity: number }[] = [];
  private pedal = false;
  private first: number | null = null;
  private last = 0;

  add(event: NoteEvent): void {
    switch (event.type) {
      case 'noteOn': {
        this.first ??= event.time;
        if (this.open.has(event.midi)) this.close(event.midi, event.time);
        this.open.set(event.midi, { start: event.time, velocity: event.velocity, pedalled: false });
        this.last = Math.max(this.last, event.time);
        break;
      }
      case 'noteOff': {
        const note = this.open.get(event.midi);
        if (!note) return;
        if (this.pedal) note.pedalled = true;
        else this.close(event.midi, event.time);
        this.last = Math.max(this.last, event.time);
        break;
      }
      case 'sustain': {
        this.pedal = event.down;
        if (!event.down) {
          for (const [midi, note] of [...this.open]) {
            if (note.pedalled) this.close(midi, event.time);
          }
        }
        break;
      }
      default:
        break; // chord and sequence events repeat notes already recorded
    }
  }

  /** Any notes recorded yet. */
  get isEmpty(): boolean {
    return this.first === null;
  }

  /** Seconds from the first note to the last note event. */
  get seconds(): number {
    return this.first === null ? 0 : (this.last - this.first) / 1000;
  }

  get noteCount(): number {
    return this.done.length + this.open.size;
  }

  /**
   * The take as notes, in seconds from the first note. Notes still held end at `now` (ms, the event
   * clock), or at the last event if no time is given.
   */
  notes(now?: number): MidiFileNote[] {
    if (this.first === null) return [];
    const first = this.first;
    const end = Math.max(now ?? this.last, this.last);
    const all = [
      ...this.done,
      ...[...this.open].map(([midi, n]) => ({ midi, start: n.start, end, velocity: n.velocity })),
    ];
    return all
      .map((n) => ({
        midi: n.midi,
        start: (n.start - first) / 1000,
        duration: Math.max(0.05, (n.end - n.start) / 1000),
        velocity: n.velocity,
      }))
      .sort((a, b) => a.start - b.start || a.midi - b.midi);
  }

  private close(midi: number, time: number): void {
    const note = this.open.get(midi);
    if (!note) return;
    this.open.delete(midi);
    this.done.push({ midi, start: note.start, end: time, velocity: note.velocity });
  }
}
