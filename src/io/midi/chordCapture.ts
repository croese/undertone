/**
 * Chord capture: turns a stream of key presses into "the user played this chord" (PLAN §5).
 *
 * Two modes (a setting):
 * - **on release**: collect every key pressed during one gesture; when all keys are up, submit the
 *   whole set. Rolled or slightly staggered chords come out as one chord, because the gesture's
 *   union is submitted, not the set held at any one moment.
 * - **on hold**: submit when the same set has been held, unchanged, for `holdMs` (default 300).
 *   Onsets within ~60 ms count as simultaneous automatically, since the timer restarts on each
 *   change. Only *adding* notes arms the timer: lifting fingers off a chord shouldn't submit the
 *   smaller chords on the way up.
 *
 * Pure logic with injected timers; MidiService feeds it physical key presses (not the sustain pedal).
 */
import type { CaptureMode, Timers } from './types';

export interface ChordCaptureOptions {
  mode: CaptureMode;
  holdMs: number;
}

export const DEFAULT_HOLD_MS = 300;

export class ChordCapture {
  private held = new Set<number>();
  private gesture = new Set<number>();
  private timer: unknown = null;
  private lastEmittedKey: string | null = null;

  constructor(
    private readonly emit: (midis: number[], time: number) => void,
    private options: ChordCaptureOptions,
    private readonly timers: Timers,
  ) {}

  configure(options: ChordCaptureOptions): void {
    this.options = options;
    this.reset();
  }

  noteOn(midi: number): void {
    this.held.add(midi);
    this.gesture.add(midi);
    if (this.options.mode === 'hold') this.armHoldTimer();
  }

  noteOff(midi: number): void {
    if (!this.held.delete(midi)) return;
    if (this.options.mode === 'release') {
      if (this.held.size === 0 && this.gesture.size > 0) {
        this.emit(sorted(this.gesture), this.timers.now());
        this.gesture.clear();
      }
      return;
    }
    // hold mode: releasing never submits; it just cancels a pending submit.
    this.cancelTimer();
    if (this.held.size === 0) {
      this.gesture.clear();
      this.lastEmittedKey = null; // the same chord may be played again next time
    }
  }

  /** Forget the current gesture without emitting (e.g. latch mode took over, device unplugged). */
  reset(): void {
    this.cancelTimer();
    this.held.clear();
    this.gesture.clear();
    this.lastEmittedKey = null;
  }

  private armHoldTimer(): void {
    this.cancelTimer();
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      const chord = sorted(this.held);
      const key = chord.join(',');
      if (chord.length === 0 || key === this.lastEmittedKey) return;
      this.lastEmittedKey = key;
      this.emit(chord, this.timers.now());
    }, this.options.holdMs);
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

function sorted(set: Set<number>): number[] {
  return [...set].sort((a, b) => a - b);
}
