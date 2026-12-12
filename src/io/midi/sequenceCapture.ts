/**
 * Sequence capture: ordered note-ons with timestamps, for melodies and scales (PLAN §5).
 *
 * A sequence ends when nothing is held and no new note arrives for `gapMs`. The drill runner (M2)
 * will also be able to end it explicitly with `flush()`, e.g. once the expected number of notes is in.
 */
import type { Timers } from './types';

export const DEFAULT_SEQUENCE_GAP_MS = 1500;

export interface SequenceNote {
  midi: number;
  time: number;
}

export class SequenceCapture {
  private notes: SequenceNote[] = [];
  private heldCount = 0;
  private timer: unknown = null;

  constructor(
    private readonly emit: (notes: SequenceNote[]) => void,
    private readonly timers: Timers,
    private gapMs = DEFAULT_SEQUENCE_GAP_MS,
  ) {}

  setGap(ms: number): void {
    this.gapMs = ms;
  }

  noteOn(midi: number, time: number): void {
    this.cancelTimer();
    this.notes.push({ midi, time });
    this.heldCount++;
  }

  noteOff(): void {
    this.heldCount = Math.max(0, this.heldCount - 1);
    if (this.heldCount === 0 && this.notes.length > 0) {
      this.cancelTimer();
      this.timer = this.timers.setTimeout(() => {
        this.timer = null;
        this.flush();
      }, this.gapMs);
    }
  }

  /** Emit what's been collected now (if anything) and start a new sequence. */
  flush(): void {
    this.cancelTimer();
    if (this.notes.length === 0) return;
    const notes = this.notes;
    this.notes = [];
    this.emit(notes);
  }

  reset(): void {
    this.cancelTimer();
    this.notes = [];
    this.heldCount = 0;
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
