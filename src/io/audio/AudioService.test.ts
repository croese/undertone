import { AudioService, installUnlockOnFirstGesture, sampleUrlMap } from './AudioService';

/** Minimal stand-in for the parts of Tone.js AudioService uses. */
function fakeTone(opts: { samplerFails?: boolean } = {}) {
  const calls: string[] = [];
  class Voice {
    constructor(public kind: string) {}
    toDestination() {
      return this;
    }
    triggerAttack(note: string) {
      calls.push(`${this.kind}:on:${note}`);
    }
    triggerRelease(note: string) {
      calls.push(`${this.kind}:off:${note}`);
    }
    releaseAll() {
      calls.push(`${this.kind}:releaseAll`);
    }
  }
  let samplerOpts: { onload: () => void; onerror: () => void } | null = null;
  const Tone = {
    start: vi.fn(() => Promise.resolve()),
    Synth: { name: 'Synth' },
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
  };
  return {
    Tone,
    calls,
    finishLoading: () => {
      if (opts.samplerFails) samplerOpts?.onerror();
      else samplerOpts?.onload();
    },
  };
}

function makeService(fake: ReturnType<typeof fakeTone>) {
  return new AudioService(
    () => Promise.resolve(fake.Tone as unknown as typeof import('tone')),
    '/samples/',
  );
}

describe('AudioService', () => {
  it('lists a sample every minor third from A0 to C8', () => {
    const urls = sampleUrlMap();
    expect(Object.keys(urls)).toHaveLength(30);
    expect(urls.A0).toBe('A0.mp3');
    expect(urls['D#4']).toBe('Ds4.mp3');
    expect(urls.C8).toBe('C8.mp3');
  });

  it('is silent before unlock', () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    audio.noteOn(60);
    audio.noteOff(60);
    expect(fake.calls).toEqual([]);
    expect(audio.currentStatus).toBe('locked');
  });

  it('plays the synth while loading, then the sampler', async () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    const statuses: string[] = [];
    audio.onStatusChange((s) => statuses.push(s));
    await audio.unlock();
    expect(fake.Tone.start).toHaveBeenCalledOnce();
    audio.noteOn(60);
    fake.finishLoading();
    audio.noteOn(64);
    audio.noteOff(60);
    expect(fake.calls).toEqual([
      'synth:on:n60',
      'sampler:on:n64',
      'sampler:off:n60',
      'synth:off:n60',
    ]);
    expect(statuses).toEqual(['loading', 'sampler']);
  });

  it('falls back to the synth if samples fail to load', async () => {
    const fake = fakeTone({ samplerFails: true });
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    expect(audio.currentStatus).toBe('synth-fallback');
    audio.noteOn(60);
    expect(fake.calls).toEqual(['synth:on:n60']);
  });

  it('reports unavailable (without rejecting) if audio cannot start, and can retry', async () => {
    const fake = fakeTone();
    let fail = true;
    const audio = new AudioService(
      () =>
        fail
          ? Promise.reject(new Error('blocked'))
          : Promise.resolve(fake.Tone as unknown as typeof import('tone')),
      '/',
    );
    await audio.unlock();
    expect(audio.currentStatus).toBe('unavailable');
    fail = false;
    await audio.unlock();
    expect(audio.currentStatus).toBe('loading');
  });

  it('unlock is idempotent', async () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    await Promise.all([audio.unlock(), audio.unlock()]);
    expect(fake.Tone.start).toHaveBeenCalledOnce();
  });

  it('playChord starts notes and stops them later; releaseAll stops everything', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    audio.playChord([60, 64], 1);
    expect(fake.calls).toEqual(['synth:on:n60', 'synth:on:n64']);
    vi.advanceTimersByTime(1000);
    expect(fake.calls).toContain('synth:off:n64');
    audio.releaseAll();
    expect(fake.calls).toContain('synth:releaseAll');
    vi.useRealTimers();
  });

  it('installUnlockOnFirstGesture unlocks once on the first pointer or key press', () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    const spy = vi.spyOn(audio, 'unlock').mockResolvedValue();
    const target = new EventTarget();
    installUnlockOnFirstGesture(audio, target);
    target.dispatchEvent(new Event('keydown'));
    target.dispatchEvent(new Event('pointerdown'));
    expect(spy).toHaveBeenCalledOnce();
  });
});
