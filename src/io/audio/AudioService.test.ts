import { fakeAudio, fakeTone } from '../../test/fakeTone';
import {
  AudioService,
  installUnlockOnFirstGesture,
  SAMPLE_WAIT_MS,
  sampleUrlMap,
} from './AudioService';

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

  it('samples load during preload, so the first note after unlock is piano (not the synth)', async () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    const statuses: string[] = [];
    audio.onStatusChange((s) => statuses.push(s));
    await audio.preload();
    fake.finishLoading(); // decoded while audio is still locked
    expect(audio.currentStatus).toBe('locked');
    await audio.unlock();
    expect(fake.Tone.start).toHaveBeenCalledOnce();
    audio.noteOn(60);
    audio.noteOff(60);
    expect(fake.calls).toEqual(['sampler:on:n60', 'sampler:off:n60', 'synth:off:n60']);
    expect(statuses).toEqual(['sampler']);
  });

  it('notes wait for samples still loading, then play on the piano', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    expect(audio.currentStatus).toBe('loading');
    audio.noteOn(60);
    expect(fake.calls).toEqual([]);
    fake.finishLoading();
    expect(fake.calls).toEqual(['sampler:on:n60']);
    expect(audio.currentStatus).toBe('sampler');
    vi.advanceTimersByTime(SAMPLE_WAIT_MS); // the fallback timer no longer matters
    audio.noteOn(64);
    expect(fake.calls).toEqual(['sampler:on:n60', 'sampler:on:n64']);
    vi.useRealTimers();
  });

  it('if samples take too long, waiting notes fall back to the synth', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    audio.noteOn(60);
    vi.advanceTimersByTime(SAMPLE_WAIT_MS - 1);
    expect(fake.calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(fake.calls).toEqual(['synth:on:n60']);
    fake.finishLoading();
    audio.noteOn(62);
    audio.noteOff(60);
    expect(fake.calls).toEqual([
      'synth:on:n60',
      'sampler:on:n62',
      'sampler:off:n60',
      'synth:off:n60',
    ]);
    vi.useRealTimers();
  });

  it('falls back to the synth if samples fail to load', async () => {
    const fake = fakeTone({ samplerFails: true });
    const audio = makeService(fake);
    await audio.unlock();
    audio.noteOn(60); // waiting for samples…
    fake.finishLoading(); // …which fail: play on the synth right away
    expect(audio.currentStatus).toBe('synth-fallback');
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
    fake.finishLoading();
    audio.playChord([60, 64], 1);
    expect(fake.calls).toEqual(['sampler:on:n60', 'sampler:on:n64']);
    vi.advanceTimersByTime(1000);
    expect(fake.calls).toContain('sampler:off:n64');
    audio.releaseAll();
    expect(fake.calls).toContain('sampler:releaseAll');
    vi.useRealTimers();
  });

  it('plays and releases live notes immediately, not after the Tone.js lookAhead', async () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    audio.noteOn(60);
    audio.noteOff(60);
    expect(fake.calls).toEqual(['sampler:on:n60', 'sampler:off:n60', 'synth:off:n60']);
    // Tone.immediate() (42 in the fake) for every call; `undefined` would mean "now + lookAhead".
    expect(fake.times).toEqual([42, 42, 42]);
  });

  it('playSteps takes a length per step, and an empty step is a rest', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const sampler = () => fake.calls.filter((c) => c.startsWith('sampler:'));
    audio.playSteps([[60], [], [64]], [0.5, 0.25, 2]);
    vi.advanceTimersByTime(0);
    expect(sampler()).toEqual(['sampler:on:n60']);
    fake.calls.length = 0;
    vi.advanceTimersByTime(750);
    expect(sampler()).toEqual(['sampler:off:n60', 'sampler:on:n64']);
    fake.calls.length = 0;
    vi.advanceTimersByTime(2000);
    expect(sampler()).toEqual(['sampler:off:n64']);
    vi.useRealTimers();
  });

  it('playSteps plays chords one after another and can be cancelled', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const sampler = () => fake.calls.filter((c) => c.startsWith('sampler:'));
    audio.playSteps([[60], [64, 67]], 1);
    vi.advanceTimersByTime(0);
    expect(sampler()).toEqual(['sampler:on:n60']);
    vi.advanceTimersByTime(1000);
    expect(sampler()).toEqual([
      'sampler:on:n60',
      'sampler:off:n60',
      'sampler:on:n64',
      'sampler:on:n67',
    ]);
    // A new playSteps stops the old one, releasing what it was sounding.
    fake.calls.length = 0;
    const stop = audio.playSteps([[72]], 1);
    expect(fake.calls).toEqual(expect.arrayContaining(['sampler:off:n64', 'sampler:off:n67']));
    fake.calls.length = 0;
    stop();
    vi.advanceTimersByTime(5000);
    expect(fake.calls.filter((c) => c.includes(':on:'))).toEqual([]);
    vi.useRealTimers();
  });

  it('installUnlockOnFirstGesture unlocks once on the first pointer or key press', async () => {
    const fake = fakeTone();
    const audio = makeService(fake);
    const spy = vi.spyOn(audio, 'unlock').mockResolvedValue();
    const target = new EventTarget();
    installUnlockOnFirstGesture(audio, target);
    target.dispatchEvent(new Event('keydown'));
    await vi.waitFor(() => {
      expect(spy).toHaveBeenCalledOnce();
    });
    await Promise.resolve();
    target.dispatchEvent(new Event('pointerdown'));
    expect(spy).toHaveBeenCalledOnce();
  });
});

describe('AudioService: preload and the first note', () => {
  it('preload imports Tone.js once, without starting audio', async () => {
    const { audio, fake, counter } = fakeAudio();
    await Promise.all([audio.preload(), audio.preload()]);
    expect(counter.loads).toBe(1);
    expect(fake.Tone.start).not.toHaveBeenCalled();
    expect(audio.currentStatus).toBe('locked');
  });

  it('after preload, unlock calls Tone.start synchronously (inside the user gesture)', async () => {
    const { audio, fake } = fakeAudio();
    await audio.preload();
    const unlocking = audio.unlock(); // no await yet: this is "inside the click handler"
    expect(fake.Tone.start).toHaveBeenCalledOnce();
    await unlocking;
    expect(audio.currentStatus).toBe('loading');
  });

  it('without preload, unlock still works (it imports first)', async () => {
    const { audio, fake } = fakeAudio();
    await audio.unlock();
    expect(fake.Tone.start).toHaveBeenCalledOnce();
  });

  it('plays notes pressed before audio was ready, if they are still held', async () => {
    const { audio, fake } = fakeAudio();
    await audio.preload();
    fake.finishLoading();
    const unlocking = audio.unlock();
    audio.noteOn(60); // the click that unlocked audio also pressed a piano key
    audio.noteOn(62);
    audio.noteOff(62); // released before audio was ready: stays silent
    expect(fake.calls).toEqual([]);
    await unlocking;
    expect(fake.calls).toEqual(['sampler:on:n60']);
    audio.noteOff(60);
    expect(fake.calls).toContain('sampler:off:n60');
  });

  it('queued notes are dropped by releaseAll', async () => {
    const { audio, fake } = fakeAudio();
    audio.noteOn(60);
    audio.releaseAll();
    await audio.unlock();
    expect(fake.calls).not.toContain('synth:on:n60');
  });

  it('a failed preload resolves null; unlock then retries the import', async () => {
    const { audio, counter } = fakeAudio(undefined, { failLoads: 1 });
    expect(await audio.preload()).toBeNull();
    await audio.unlock();
    expect(counter.loads).toBe(2);
    expect(audio.currentStatus).toBe('loading');
  });

  it('the gesture listener stays installed until audio actually starts', async () => {
    const { audio, counter } = fakeAudio(undefined, { failLoads: 1 });
    const target = new EventTarget();
    installUnlockOnFirstGesture(audio, target);
    target.dispatchEvent(new Event('pointerdown')); // import fails
    await vi.waitFor(() => {
      expect(audio.currentStatus).toBe('unavailable');
    });
    target.dispatchEvent(new Event('keydown')); // retried, succeeds
    await vi.waitFor(() => {
      expect(audio.currentStatus).toBe('loading');
    });
    const loads = counter.loads;
    target.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();
    expect(counter.loads).toBe(loads); // removed after success
  });
});

describe('AudioService: playback route (MIDI out)', () => {
  function sink() {
    const calls: string[] = [];
    return {
      calls,
      sink: {
        noteOn: (m: number, v: number) => calls.push(`on:${String(m)}:${String(v)}`),
        noteOff: (m: number) => calls.push(`off:${String(m)}`),
      },
    };
  }

  it('sends playSteps to a sink only, even before audio is unlocked', () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    const out = sink();
    audio.setPlaybackRoute({ builtIn: false, sink: out.sink });
    expect(audio.playsWithoutGesture).toBe(true);
    audio.playSteps([[60], [64]], 1);
    vi.advanceTimersByTime(2000);
    expect(out.calls).toEqual(['on:60:90', 'off:60', 'on:64:90', 'off:64']);
    expect(fake.calls).toEqual([]);
    vi.useRealTimers();
  });

  it('plays on both when asked, and live notes stay on the built-in piano only', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const out = sink();
    audio.setPlaybackRoute({ builtIn: true, sink: out.sink });
    audio.playChord([60, 64], 1);
    expect(out.calls).toEqual(['on:60:90', 'on:64:90']);
    expect(fake.calls.filter((c) => c.startsWith('sampler:on'))).toHaveLength(2);
    audio.noteOn(72);
    expect(out.calls).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(out.calls.slice(2)).toEqual(['off:60', 'off:64']);
    vi.useRealTimers();
  });

  it('plays timed notes and clicks on the audio clock (M5)', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const out = sink();
    audio.setPlaybackRoute({ builtIn: true, sink: out.sink });
    const stop = audio.playTimed(
      [
        { midis: [60], start: 0, length: 0.5 },
        { midis: [62], start: 0.5, length: 0.5 },
      ],
      [{ at: 0, level: 'bar' }],
    );
    // Booked straight away within the lookahead: the first note (attack + release) and the click.
    const origin = fake.clock.now + 0.1;
    expect(fake.calls.slice(-3)).toEqual(['sampler:on:n60', 'sampler:off:n60', 'click:1760']);
    expect(fake.times.at(-3)).toBeCloseTo(origin);
    expect(fake.times.at(-2)).toBeCloseTo(origin + 0.475);
    fake.clock.now += 0.5;
    vi.advanceTimersByTime(25);
    expect(fake.calls.at(-2)).toBe('sampler:on:n62');
    expect(fake.times.at(-2)).toBeCloseTo(origin + 0.5);
    // MIDI out follows on timers.
    vi.advanceTimersByTime(100);
    expect(out.calls[0]).toBe('on:60:90');
    stop();
    vi.advanceTimersByTime(2000);
    expect(out.calls).toEqual(['on:60:90', 'on:62:90', 'off:60', 'off:62']);
    vi.useRealTimers();
  });

  it('plays drums on the built-in kit and on MIDI channel 10, and the lead always built in (M8c)', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const calls: string[] = [];
    audio.setPlaybackRoute({
      builtIn: true,
      sink: {
        noteOn: (m, v, ch) => calls.push(`on:${String(m)}:${String(v)}:${String(ch ?? 'own')}`),
        noteOff: (m, ch) => calls.push(`off:${String(m)}:${String(ch ?? 'own')}`),
      },
    });
    audio.playTimed([
      { midis: [36, 42], start: 0, length: 0.25, voice: 'drums', velocity: 100 },
      { midis: [38], start: 0, length: 0.25, voice: 'drums' },
    ]);
    expect(fake.calls).toEqual(expect.arrayContaining(['drum:kick', 'drum:hat', 'drum:snare']));
    vi.advanceTimersByTime(300);
    expect(calls).toEqual(
      expect.arrayContaining(['on:36:100:10', 'on:42:100:10', 'on:38:90:10', 'off:36:10']),
    );
    // MIDI out only: the lead still sounds built in, and never goes to the sink.
    calls.length = 0;
    audio.setPlaybackRoute({
      builtIn: false,
      sink: { noteOn: (m) => calls.push(`on:${String(m)}`), noteOff: () => undefined },
    });
    fake.calls.length = 0;
    audio.playTimed([{ midis: [72], start: 0, length: 0.5, voice: 'lead' }]);
    expect(fake.calls).toContain('synth:on:n72');
    vi.advanceTimersByTime(600);
    expect(calls).toEqual([]);
    vi.useRealTimers();
  });

  it('says when timed playback starts, on the performance clock (M5b)', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    await audio.unlock();
    fake.finishLoading();
    const now = performance.now();
    const onStart = vi.fn();
    audio.playTimed([], [{ at: 0, level: 'bar' }], { onStart });
    // No output timestamp in the fake: now + the scheduler's 0.1 s delay.
    expect(onStart).toHaveBeenCalledOnce();
    expect(onStart.mock.calls[0]?.[0]).toBeCloseTo(now + 100, -1);
    vi.useRealTimers();
  });

  it('runs clicks until stopped, after starting audio if needed', async () => {
    vi.useFakeTimers();
    const fake = fakeTone();
    const audio = makeService(fake);
    const stop = audio.startClicks(
      (function* () {
        for (let i = 0; ; i++) yield { at: i * 0.5, level: 'beat' as const };
      })(),
    );
    await vi.waitFor(() => {
      expect(fake.calls).toContain('click:1320');
    });
    fake.clock.now += 1;
    vi.advanceTimersByTime(25);
    const clicks = fake.calls.filter((c) => c.startsWith('click')).length;
    expect(clicks).toBe(3);
    stop();
    fake.clock.now += 5;
    vi.advanceTimersByTime(100);
    expect(fake.calls.filter((c) => c.startsWith('click'))).toHaveLength(clicks);
    vi.useRealTimers();
  });

  it('ends notes on the old route when the route changes', () => {
    vi.useFakeTimers();
    const audio = makeService(fakeTone());
    const first = sink();
    audio.setPlaybackRoute({ builtIn: false, sink: first.sink });
    audio.playSteps([[60]], 2);
    vi.advanceTimersByTime(0);
    audio.setPlaybackRoute({ builtIn: true, sink: null });
    expect(first.calls).toEqual(['on:60:90', 'off:60']);
    expect(audio.playsWithoutGesture).toBe(false);
    vi.useRealTimers();
  });
});
