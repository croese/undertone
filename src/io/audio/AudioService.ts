/**
 * AudioService: everything the app plays goes through here (PLAN §2, ARCHITECTURE §3 "IO").
 *
 * - A Tone.js `Sampler` with the bundled Salamander Grand piano samples (every minor third, A0–C8;
 *   the sampler repitches the nearest sample to fill the gaps).
 * - A `PolySynth` fallback that plays while the samples are still loading or if they fail to load.
 * - Browsers keep audio suspended until a user gesture (autoplay policy), so `unlock()` must be
 *   called from a click/keypress. `installUnlockOnFirstGesture()` does that once, globally.
 *
 * Tone.js is imported lazily so the (large) audio code isn't in the first page load and unit tests
 * can swap it for a fake.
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

export class AudioService {
  private tone: ToneModule | null = null;
  private sampler: Voice | null = null;
  private synth: Voice | null = null;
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
   * Start the audio context (needs a user gesture) and begin loading samples. Idempotent.
   * Never rejects: if audio can't start, the status becomes 'unavailable' and a later call retries.
   */
  unlock(): Promise<void> {
    this.unlocking ??= this.doUnlock().catch(() => {
      this.unlocking = null;
      this.setStatus('unavailable');
    });
    return this.unlocking;
  }

  private async doUnlock(): Promise<void> {
    const Tone = await this.loadTone();
    this.tone = Tone;
    await Tone.start();
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.3, sustain: 0.4, release: 0.8 },
    }).toDestination();
    this.setStatus('loading');
    const sampler = new Tone.Sampler({
      urls: sampleUrlMap(),
      baseUrl: this.baseUrl,
      release: 1,
      onload: () => {
        this.sampler = sampler;
        this.setStatus('sampler');
      },
      onerror: () => {
        this.setStatus('synth-fallback');
      },
    }).toDestination();
  }

  /** Start a note. Before the audio is unlocked this is silently ignored. */
  noteOn(midi: number, velocity = 96): void {
    const voice = this.voice();
    if (!voice || !this.tone) return;
    voice.triggerAttack(this.tone.Frequency(midi, 'midi').toNote(), undefined, velocity / 127);
  }

  noteOff(midi: number): void {
    if (!this.tone) return;
    const note = this.tone.Frequency(midi, 'midi').toNote();
    // Release on both: a note started on the synth may finish after the sampler has loaded.
    this.sampler?.triggerRelease(note);
    this.synth?.triggerRelease(note);
  }

  /** Play notes together for a duration in seconds (e.g. a "test sound" button). */
  playChord(midis: number[], seconds = 1.2, velocity = 90): void {
    for (const m of midis) this.noteOn(m, velocity);
    globalThis.setTimeout(() => {
      for (const m of midis) this.noteOff(m);
    }, seconds * 1000);
  }

  releaseAll(): void {
    this.sampler?.releaseAll();
    this.synth?.releaseAll();
  }

  private voice(): Voice | null {
    return this.sampler ?? this.synth;
  }

  private setStatus(status: AudioStatus): void {
    this.status = status;
    for (const l of this.listeners) l(status);
  }
}

/**
 * Unlock audio on the first pointer or key press anywhere on the page. Returns an uninstaller.
 * (Browsers only allow `AudioContext.resume()` inside a user-gesture handler.)
 */
export function installUnlockOnFirstGesture(audio: AudioService, target: EventTarget = window) {
  const handler = () => {
    void audio.unlock();
    remove();
  };
  const remove = () => {
    target.removeEventListener('pointerdown', handler, true);
    target.removeEventListener('keydown', handler, true);
  };
  target.addEventListener('pointerdown', handler, true);
  target.addEventListener('keydown', handler, true);
  return remove;
}
