/**
 * AudioService: everything the app plays goes through here (PLAN §2, ARCHITECTURE §3 "IO").
 *
 * - A Tone.js `Sampler` with the bundled Salamander Grand piano samples (every minor third, A0–C8;
 *   the sampler repitches the nearest sample to fill the gaps).
 * - A `PolySynth` fallback for when the samples fail to load, or are still loading more than
 *   SAMPLE_WAIT_MS after audio started (notes wait that long rather than switch instruments).
 * - Browsers keep audio suspended until a user gesture (autoplay policy), so `unlock()` must be
 *   called from a click/keypress. `installUnlockOnFirstGesture()` does that once, globally.
 *   MIDI input is *not* a user gesture: with only a MIDI keyboard, audio stays locked until the user
 *   clicks or presses a key (the UI shows a prompt for that).
 *
 * Playback route (M3b, PLAN §5 "MIDI output"): what the app plays (`playChord`, `playSteps`) goes to the
 * built-in piano, a `NoteSink` (MIDI out, wired in `app/wiring.ts`), or both. Live notes (`noteOn`/`noteOff`,
 * the "play sound for my keyboard" echo) always use the built-in piano; the keyboard's MIDI echo is wired
 * separately. A sink needs no unlocked audio, so MIDI-out-only playback works before the first click.
 *
 * Tone.js is imported lazily so the (large) audio code isn't in the first page load and unit tests
 * can swap it for a fake. `preload()` fetches it right after the first render and starts loading the
 * samples (without starting the audio context), so that `unlock()` can call `Tone.start()`
 * synchronously inside the gesture and the first note is already piano. Notes played before audio
 * is ready are queued and start as soon as it is, if still held.
 */

export type AudioStatus = 'locked' | 'loading' | 'sampler' | 'synth-fallback' | 'unavailable';

type ToneModule = typeof import('tone');

interface Voice {
  triggerAttack(note: string | number, time?: number, velocity?: number): unknown;
  triggerRelease(note: string | number, time?: number): unknown;
  releaseAll(time?: number): unknown;
}

/** Sample files present in public/samples/piano/: A, C, D♯, F♯ in each octave ("Ds" = D♯). */
export function sampleUrlMap(): Record<string, string> {
  const urls: Record<string, string> = { A0: 'A0.mp3' };
  for (let octave = 1; octave <= 7; octave++) {
    for (const [note, file] of [
      ['C', 'C'],
      ['D#', 'Ds'],
      ['F#', 'Fs'],
      ['A', 'A'],
    ] as const) {
      urls[`${note}${octave}`] = `${file}${octave}.mp3`;
    }
  }
  urls.C8 = 'C8.mp3';
  return urls;
}

type StatusListener = (status: AudioStatus) => void;

/** Somewhere else to send playback, e.g. a MIDI output. */
export interface NoteSink {
  noteOn(midi: number, velocity: number): void;
  noteOff(midi: number): void;
}

export interface PlaybackRoute {
  builtIn: boolean;
  sink: NoteSink | null;
}

/**
 * After audio starts, how long notes wait for the piano samples before falling back to the synth.
 * Locally the samples are usually decoded long before the first key press (they load during
 * preload), so this only matters on a slow first load. Switching timbre mid-phrase sounds like a
 * wrong note, so a short wait is better than an instant synth note.
 */
export const SAMPLE_WAIT_MS = 1000;

export class AudioService {
  /** The loaded Tone.js module (from `preload`), before or after the context is started. */
  private toneModule: ToneModule | null = null;
  private preloading: Promise<ToneModule | null> | null = null;
  private sampler: Voice | null = null;
  private synth: Voice | null = null;
  private samplesLoaded = false;
  private samplesFailed = false;
  /** Audio context running (after a user gesture). */
  private started = false;
  /** SAMPLE_WAIT_MS has passed since start: play on the synth if samples still aren't ready. */
  private synthAllowed = false;
  /** Notes pressed (and not yet released) while no voice could play them: midi → velocity. */
  private readonly pending = new Map<number, number>();
  private status: AudioStatus = 'locked';
  private unlocking: Promise<void> | null = null;
  private readonly listeners = new Set<StatusListener>();

  constructor(
    private readonly loadTone: () => Promise<ToneModule> = () => import('tone'),
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}samples/piano/`,
  ) {}

  get currentStatus(): AudioStatus {
    return this.status;
  }

  onStatusChange(listener: StatusListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Fetch Tone.js and start downloading and decoding the piano samples, without starting audio
   * (no gesture needed: decoding works while the audio context is suspended). Call it early, e.g.
   * right after the first render. Idempotent; never rejects (resolves `null` on failure, retried).
   */
  preload(): Promise<ToneModule | null> {
    this.preloading ??= this.loadTone().then(
      (Tone) => {
        this.toneModule = Tone;
        this.createVoices(Tone);
        return Tone;
      },
      () => {
        this.preloading = null;
        return null;
      },
    );
    return this.preloading;
  }

  /**
   * Start the audio context (needs a user gesture). Idempotent.
   * Never rejects: if audio can't start, the status becomes 'unavailable' and a later call retries.
   */
  unlock(): Promise<void> {
    this.unlocking ??= this.startAudio().catch(() => {
      this.unlocking = null;
      this.setStatus('unavailable');
    });
    return this.unlocking;
  }

  /**
   * Deliberately not `async`: when Tone.js is already preloaded, `Tone.start()` is called
   * synchronously, i.e. still inside the click/keypress handler, which is what browsers require.
   * Only if preloading hasn't finished do we have to wait for the import first.
   */
  private startAudio(): Promise<void> {
    if (this.toneModule) return this.startWith(this.toneModule);
    return this.preload().then((Tone) => {
      if (!Tone) throw new Error('Tone.js failed to load');
      return this.startWith(Tone);
    });
  }

  private startWith(Tone: ToneModule): Promise<void> {
    return Tone.start().then(() => {
      this.started = true;
      globalThis.setTimeout(() => {
        this.synthAllowed = true;
        this.flushPending();
      }, SAMPLE_WAIT_MS);
      this.updateStatus();
      this.flushPending();
    });
  }

  /** Both voices are created at preload time, so the samples load before the first key press. */
  private createVoices(Tone: ToneModule): void {
    if (this.synth) return;
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.3, sustain: 0.4, release: 0.8 },
    }).toDestination();
    const sampler = new Tone.Sampler({
      urls: sampleUrlMap(),
      baseUrl: this.baseUrl,
      release: 1,
      onload: () => {
        this.sampler = sampler;
        this.samplesLoaded = true;
        this.updateStatus();
        this.flushPending();
      },
      onerror: () => {
        this.samplesFailed = true;
        this.updateStatus();
        this.flushPending();
      },
    }).toDestination();
  }

  /**
   * Start a note. If nothing can play it yet (audio not started, or samples still loading) it's
   * queued, and plays as soon as possible if it hasn't been released by then.
   *
   * Live notes use `Tone.immediate()`. Without a time, Tone.js schedules at "now + lookAhead" (0.1 s by
   * default, meant for sequencing), which made every key sound late: you'd hear the keyboard's own key
   * click first, then the note. The lookAhead itself stays, for scheduled playback (metronome, M5).
   */
  noteOn(midi: number, velocity = 96): void {
    const voice = this.voice();
    if (!voice || !this.toneModule) {
      this.pending.set(midi, velocity);
      return;
    }
    voice.triggerAttack(
      this.toneModule.Frequency(midi, 'midi').toNote(),
      this.toneModule.immediate(),
      velocity / 127,
    );
  }

  noteOff(midi: number): void {
    this.pending.delete(midi);
    if (!this.started || !this.toneModule) return;
    const note = this.toneModule.Frequency(midi, 'midi').toNote();
    const now = this.toneModule.immediate();
    // Release on both: a note started on the synth may finish after the sampler has loaded.
    this.sampler?.triggerRelease(note, now);
    this.synth?.triggerRelease(note, now);
  }

  private route: PlaybackRoute = { builtIn: true, sink: null };

  /** Where `playChord` and `playSteps` send notes. Ends anything they're playing on the old route. */
  setPlaybackRoute(route: PlaybackRoute): void {
    this.stopSteps();
    this.route = route;
  }

  /** Playback goes somewhere that doesn't need a click to start (a MIDI output). */
  get playsWithoutGesture(): boolean {
    return this.route.sink !== null;
  }

  private playbackOn(midi: number, velocity: number): void {
    if (this.route.builtIn) this.noteOn(midi, velocity);
    this.route.sink?.noteOn(midi, velocity);
  }

  private playbackOff(midi: number): void {
    if (this.route.builtIn) this.noteOff(midi);
    this.route.sink?.noteOff(midi);
  }

  /** Play notes together for a duration in seconds (e.g. a "test sound" button). */
  playChord(midis: number[], seconds = 1.2, velocity = 90): void {
    const route = this.route;
    for (const m of midis) this.playbackOn(m, velocity);
    globalThis.setTimeout(() => {
      // Off on the route the notes started on, even if it changed meanwhile.
      for (const m of midis) {
        if (route.builtIn) this.noteOff(m);
        route.sink?.noteOff(m);
      }
    }, seconds * 1000);
  }

  /**
   * Play steps one after another, each a chord (one note = a melody step), e.g. a melodic interval
   * `[[60], [64]]` or a harmonic one `[[60, 64]]`; an empty step is a rest. `stepSeconds` is one length
   * for every step, or one per step (a quick cadence, then a chord that rings). Stops anything this
   * method started before. Returns a canceller.
   */
  playSteps(
    steps: readonly (readonly number[])[],
    stepSeconds: number | readonly number[] = 0.9,
    velocity = 90,
  ): () => void {
    this.stopSteps();
    const timers: ReturnType<typeof setTimeout>[] = [];
    const sounding = new Set<number>();
    const stop = () => {
      for (const t of timers) globalThis.clearTimeout(t);
      for (const m of sounding) this.playbackOff(m);
      sounding.clear();
      if (this.stopSteps === stop) this.stopSteps = () => undefined;
    };
    const lengths = steps.map((_, i) =>
      typeof stepSeconds === 'number' ? stepSeconds : (stepSeconds[i] ?? stepSeconds.at(-1) ?? 0.9),
    );
    let start = 0;
    steps.forEach((step, i) => {
      const at = start;
      const length = lengths[i] as number;
      start += length;
      timers.push(
        globalThis.setTimeout(() => {
          for (const m of step) {
            this.playbackOn(m, velocity);
            sounding.add(m);
          }
        }, at * 1000),
        globalThis.setTimeout(
          () => {
            for (const m of step) {
              this.playbackOff(m);
              sounding.delete(m);
            }
          },
          (at + length) * 1000 - 50,
        ),
      );
    });
    this.stopSteps = stop;
    return stop;
  }

  /** Cancels the current `playSteps`, if any. */
  private stopSteps: () => void = () => undefined;

  releaseAll(): void {
    this.pending.clear();
    if (!this.started) return;
    this.sampler?.releaseAll();
    this.synth?.releaseAll();
  }

  /** The piano once its samples are in; the synth only if they failed or are taking too long. */
  private voice(): Voice | null {
    if (!this.started) return null;
    if (this.samplesLoaded) return this.sampler;
    if (this.samplesFailed || this.synthAllowed) return this.synth;
    return null;
  }

  private flushPending(): void {
    if (!this.voice()) return;
    const held = [...this.pending];
    this.pending.clear();
    for (const [midi, velocity] of held) this.noteOn(midi, velocity);
  }

  private updateStatus(): void {
    if (!this.started) return; // stays 'locked' (or 'unavailable') until a gesture starts audio
    this.setStatus(
      this.samplesLoaded ? 'sampler' : this.samplesFailed ? 'synth-fallback' : 'loading',
    );
  }

  private setStatus(status: AudioStatus): void {
    if (status === this.status) return;
    this.status = status;
    for (const l of this.listeners) l(status);
  }
}

/**
 * Unlock audio on the first pointer or key press anywhere on the page. Returns an uninstaller.
 * (Browsers only allow `AudioContext.resume()` inside a user-gesture handler.) Listeners use the
 * capture phase, so they run before the piano's own handlers for the same click or key press. They
 * stay installed until audio has started, so a failed attempt is retried on the next gesture.
 */
export function installUnlockOnFirstGesture(audio: AudioService, target: EventTarget = window) {
  const handler = () => {
    void audio.unlock().then(() => {
      if (audio.currentStatus !== 'unavailable') remove();
    });
  };
  const remove = () => {
    target.removeEventListener('pointerdown', handler, true);
    target.removeEventListener('keydown', handler, true);
  };
  target.addEventListener('pointerdown', handler, true);
  target.addEventListener('keydown', handler, true);
  return remove;
}
