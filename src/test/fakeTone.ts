/**
 * A stand-in for the parts of Tone.js that AudioService uses. Records calls as strings like
 * "synth:on:n60" ("n60" is the fake note name for MIDI 60). `finishLoading()` fires the sampler's
 * onload (or onerror with `samplerFails`).
 */
import { vi } from 'vitest';
import { AudioService } from '../io/audio/AudioService';

export function fakeTone(opts: { samplerFails?: boolean } = {}) {
  const calls: string[] = [];
  /** The `time` argument of each attack/release, in the same order as `calls`. */
  const times: (number | undefined)[] = [];
  class Voice {
    constructor(public kind: string) {}
    toDestination() {
      return this;
    }
    triggerAttack(note: string, time?: number) {
      calls.push(`${this.kind}:on:${note}`);
      times.push(time);
    }
    triggerRelease(note: string, time?: number) {
      calls.push(`${this.kind}:off:${note}`);
      times.push(time);
    }
    releaseAll() {
      calls.push(`${this.kind}:releaseAll`);
    }
  }
  const clock = { now: 100 };
  let samplerOpts: { onload: () => void; onerror: () => void } | null = null;
  const Tone = {
    start: vi.fn(() => Promise.resolve()),
    Synth: class {
      toDestination() {
        return this;
      }
      triggerAttackRelease(note: number, _duration: number, time?: number) {
        calls.push(`click:${String(note)}`);
        times.push(time);
      }
    },
    // The drum kit (M8c): each hit recorded as "drum:<kind>".
    MembraneSynth: class {
      toDestination() {
        return this;
      }
      triggerAttackRelease(_note: unknown, _duration: number, time?: number) {
        calls.push('drum:kick');
        times.push(time);
      }
    },
    NoiseSynth: class {
      constructor(private o: { noise?: { type?: string } } = {}) {}
      toDestination() {
        return this;
      }
      triggerAttackRelease(_duration: number, time?: number) {
        calls.push(`drum:${this.o.noise?.type === 'pink' ? 'stick' : 'snare'}`);
        times.push(time);
      }
    },
    MetalSynth: class {
      toDestination() {
        return this;
      }
      triggerAttackRelease(_note: unknown, _duration: number, time?: number) {
        calls.push('drum:hat');
        times.push(time);
      }
    },
    PolySynth: class extends Voice {
      constructor() {
        super('synth');
      }
    },
    Sampler: class extends Voice {
      constructor(o: { onload: () => void; onerror: () => void }) {
        super('sampler');
        samplerOpts = o;
      }
    },
    Frequency: (midi: number) => ({ toNote: () => `n${midi}` }),
    /** The audio clock right now, with no lookAhead (fake: always 42). */
    immediate: () => 42,
    /** The audio context; `clock.now` is its time (advance it in tests). */
    getContext: () => ({ currentTime: clock.now }),
  };
  return {
    Tone,
    calls,
    times,
    clock,
    finishLoading: () => {
      if (opts.samplerFails) samplerOpts?.onerror();
      else samplerOpts?.onload();
    },
  };
}

export type FakeTone = ReturnType<typeof fakeTone>;

/** An AudioService backed by a fake Tone module. `loads` counts how often Tone.js was imported. */
export function fakeAudio(fake: FakeTone = fakeTone(), opts: { failLoads?: number } = {}) {
  let failures = opts.failLoads ?? 0;
  const counter = { loads: 0 };
  const audio = new AudioService(() => {
    counter.loads++;
    if (failures > 0) {
      failures--;
      return Promise.reject(new Error('import failed'));
    }
    return Promise.resolve(fake.Tone as unknown as typeof import('tone'));
  }, '/samples/');
  return { audio, fake, counter };
}
