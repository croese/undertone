/**
 * Auto-detects the key from recent playing (PLAN §5: "infer a key from recent notes … over a rolling
 * window"). Each note adds weight to its pitch class; weights fade with a half-life, so the guess follows
 * modulations. `estimateKey` (Krumhansl–Kessler) ranks keys from the weights.
 *
 * To stop the display flickering between close keys, the current key only changes when another key
 * correlates clearly better (`margin`). Time is passed in, so this stays pure and testable.
 */
import { estimateKey, type KeyContext, sameKey } from './key';
import { mod } from './pitch';

export interface KeyTrackerOptions {
  /** Seconds for a note's weight to halve. */
  halfLife: number;
  /** How much better (correlation) a new key must score before it replaces the current one. */
  margin: number;
  /** Below this correlation there's no confident key. */
  minScore: number;
  /** Notes needed before guessing at all. */
  minNotes: number;
}

const DEFAULTS: KeyTrackerOptions = { halfLife: 20, margin: 0.05, minScore: 0.5, minNotes: 5 };

export class KeyTracker {
  private readonly options: KeyTrackerOptions;
  private weights = new Array<number>(12).fill(0);
  private lastTime: number | null = null;
  private notes = 0;
  private current: KeyContext | null = null;

  constructor(options: Partial<KeyTrackerOptions> = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  /** Record a played note at `time` (ms). Returns the key after this note (or null if unsure). */
  add(midi: number, time: number): KeyContext | null {
    this.decayTo(time);
    const pc = mod(midi, 12);
    this.weights[pc] = (this.weights[pc] ?? 0) + 1;
    this.notes++;
    this.update();
    return this.current;
  }

  get key(): KeyContext | null {
    return this.current;
  }

  reset(): void {
    this.weights.fill(0);
    this.lastTime = null;
    this.notes = 0;
    this.current = null;
  }

  private decayTo(time: number): void {
    if (this.lastTime !== null && time > this.lastTime) {
      const factor = Math.pow(0.5, (time - this.lastTime) / 1000 / this.options.halfLife);
      this.weights = this.weights.map((w) => w * factor);
    }
    this.lastTime = time;
  }

  private update(): void {
    if (this.notes < this.options.minNotes) return;
    const ranked = estimateKey(this.weights);
    const best = ranked[0];
    if (!best || best.score < this.options.minScore) return;
    const current = this.current;
    if (!current) {
      this.current = best.key;
      return;
    }
    const currentScore = ranked.find((e) => sameKey(e.key, current))?.score ?? -1;
    if (!sameKey(best.key, current) && best.score - currentScore > this.options.margin)
      this.current = best.key;
  }
}
