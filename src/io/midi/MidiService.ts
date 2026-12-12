/**
 * MidiService: the single entry point for note input (PLAN §5, ARCHITECTURE §3 "IO").
 *
 * - Talks to Web MIDI: requests access, lists inputs, follows hot-plug, decodes messages.
 * - Accepts the same presses from the on-screen piano and the computer keyboard (`press`/`release`),
 *   so every source produces identical `NoteEvent`s.
 * - Tracks held/sounding notes (with the sustain pedal), runs chord and sequence capture, and owns
 *   latch mode (click keys on, then Submit).
 *
 * It knows nothing about React or the stores; `src/app/wiring.ts` connects it to them. That keeps it
 * testable with a fake `navigator.requestMIDIAccess`.
 */
import { ChordCapture, DEFAULT_HOLD_MS, type ChordCaptureOptions } from './chordCapture';
import { parseMidiMessage } from './midiMessage';
import { NoteTracker } from './noteTracker';
import { SequenceCapture } from './sequenceCapture';
import {
  browserTimers,
  type HeldSnapshot,
  type InputSource,
  type MidiDeviceInfo,
  type MidiStatus,
  type NoteEvent,
  type NoteEventListener,
  type Timers,
} from './types';

export interface MidiServiceState {
  status: MidiStatus;
  devices: MidiDeviceInfo[];
  /** `null` = listen to all connected inputs. */
  selectedInputId: string | null;
  /** True when listening to every connected input (chosen, or because the chosen one is missing). */
  listeningToAll: boolean;
  latch: boolean;
  snapshot: HeldSnapshot;
}

type StateListener = (state: MidiServiceState) => void;

const DEFAULT_UI_VELOCITY = 96;

export class MidiService {
  private status: MidiStatus = 'pending';
  private access: MIDIAccess | null = null;
  private selectedInputId: string | null = null;
  private attached = new Set<MIDIInput>();
  private latch = false;
  private readonly latched = new Set<number>();

  private readonly tracker = new NoteTracker();
  /** Which sources hold each key, so a mouse and a MIDI key on the same note don't fight. */
  private readonly holders = new Map<number, Set<InputSource>>();
  private readonly chordCapture: ChordCapture;
  private readonly sequenceCapture: SequenceCapture;
  /** Source of the most recent press, used to attribute capture events. */
  private lastSource: InputSource = 'midi';

  private readonly noteListeners = new Set<NoteEventListener>();
  private readonly stateListeners = new Set<StateListener>();

  constructor(
    private readonly timers: Timers = browserTimers,
    private readonly nav: Pick<Navigator, 'requestMIDIAccess'> | undefined = typeof navigator ===
    'undefined'
      ? undefined
      : navigator,
    captureOptions: ChordCaptureOptions = { mode: 'release', holdMs: DEFAULT_HOLD_MS },
  ) {
    this.chordCapture = new ChordCapture(
      (midis, time) => {
        this.emit({ type: 'chord', midis, time, source: this.lastSource });
      },
      captureOptions,
      timers,
    );
    this.sequenceCapture = new SequenceCapture((notes) => {
      this.emit({ type: 'sequence', notes, source: this.lastSource });
    }, timers);
  }

  // ---------------------------------------------------------------- Web MIDI

  /** Ask for MIDI access. Safe to call again (e.g. a "Retry" button after a denied prompt). */
  async init(): Promise<void> {
    if (!this.nav || typeof this.nav.requestMIDIAccess !== 'function') {
      this.setStatus('unsupported');
      return;
    }
    this.setStatus('pending');
    try {
      // sysex: false → no extra permission needed beyond basic MIDI.
      const access = await this.nav.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = () => {
        this.onDevicesChanged();
      };
      this.status = 'ready';
      this.onDevicesChanged();
    } catch {
      this.setStatus('denied');
    }
  }

  /** Listen to one input by id, or to all inputs with `null`. */
  selectInput(id: string | null): void {
    this.selectedInputId = id;
    this.attachInputs();
    this.notifyState();
  }

  private onDevicesChanged(): void {
    this.attachInputs();
    this.notifyState();
  }

  private devices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    return [...this.access.inputs.values()].map((input) => ({
      id: input.id,
      name: input.name ?? 'Unknown device',
      manufacturer: input.manufacturer ?? '',
      state: input.state,
    }));
  }

  private attachInputs(): void {
    const connected = this.access
      ? [...this.access.inputs.values()].filter((i) => i.state === 'connected')
      : [];
    // A remembered device that isn't plugged in falls back to "all inputs" so the app still hears you.
    const listenToAll = !this.isSelectedInputConnected(connected);
    const wanted = new Set(connected.filter((i) => listenToAll || i.id === this.selectedInputId));
    let lostAny = false;
    for (const input of this.attached) {
      if (!wanted.has(input)) {
        input.onmidimessage = null;
        this.attached.delete(input);
        lostAny = true;
      }
    }
    for (const input of wanted) {
      if (!this.attached.has(input)) {
        // Setting onmidimessage implicitly opens the port (Web MIDI spec).
        input.onmidimessage = (e) => {
          this.handleMidiMessage(e);
        };
        this.attached.add(input);
      }
    }
    // A device went away mid-note: don't leave its notes stuck on.
    if (lostAny) this.releaseSource('midi');
  }

  private isSelectedInputConnected(connected: MIDIInput[]): boolean {
    return this.selectedInputId !== null && connected.some((i) => i.id === this.selectedInputId);
  }

  private handleMidiMessage(e: MIDIMessageEvent): void {
    const msg = parseMidiMessage(e.data);
    const time = e.timeStamp || this.timers.now();
    switch (msg.kind) {
      case 'noteOn':
        this.press(msg.note, 'midi', msg.velocity, time);
        break;
      case 'noteOff':
        this.release(msg.note, 'midi', time);
        break;
      case 'sustain':
        this.setSustain(msg.down, 'midi', time);
        break;
      case 'allNotesOff':
        this.releaseSource('midi', time);
        break;
      case 'other':
        break;
    }
  }

  // ------------------------------------------------- note input (all sources)

  press(
    midi: number,
    source: InputSource,
    velocity = DEFAULT_UI_VELOCITY,
    time = this.timers.now(),
  ): void {
    const holders = this.holders.get(midi);
    if (holders?.size) {
      // Already down from another source (or a repeated note-on): just record the extra holder.
      holders.add(source);
      return;
    }
    this.holders.set(midi, new Set([source]));
    this.lastSource = source;
    this.tracker.press(midi);
    this.emit({ type: 'noteOn', midi, velocity, time, source });
    this.sequenceCapture.noteOn(midi, time);
    if (this.capturesChords(source)) this.chordCapture.noteOn(midi);
    this.notifyState();
  }

  release(midi: number, source: InputSource, time = this.timers.now()): void {
    const holders = this.holders.get(midi);
    if (!holders?.delete(source)) return;
    if (holders.size > 0) return;
    this.holders.delete(midi);
    this.latched.delete(midi);
    this.tracker.release(midi);
    this.emit({ type: 'noteOff', midi, time, source });
    this.sequenceCapture.noteOff();
    this.chordCapture.noteOff(midi);
    this.notifyState();
  }

  /** Release every key held by one source (window blur, device unplugged, "all notes off"). */
  releaseSource(source: InputSource, time = this.timers.now()): void {
    for (const [midi, holders] of [...this.holders]) {
      if (holders.has(source)) this.release(midi, source, time);
    }
    if (source === 'midi' && this.tracker.sustain) this.setSustain(false, 'midi', time);
  }

  setSustain(down: boolean, source: InputSource, time = this.timers.now()): void {
    if (this.tracker.sustain === down) return;
    this.tracker.setSustain(down);
    this.emit({ type: 'sustain', down, time, source });
    this.notifyState();
  }

  // ---------------------------------------------------------------- latch mode

  /**
   * Latch mode (on-screen piano and computer keyboard): a click/keypress toggles a key on or off,
   * so chords can be built without holding several keys. Submit sends them as one chord.
   * MIDI hardware is unaffected: physical chords work as usual.
   */
  setLatch(on: boolean): void {
    if (this.latch === on) return;
    if (!on) this.clearLatch();
    this.latch = on;
    this.chordCapture.reset();
    this.notifyState();
  }

  get isLatched(): boolean {
    return this.latch;
  }

  toggleLatched(midi: number, source: Exclude<InputSource, 'midi'>): void {
    if (this.latched.has(midi)) {
      this.release(midi, source);
    } else {
      this.press(midi, source);
      if (this.holders.get(midi)?.has(source)) this.latched.add(midi);
      this.notifyState();
    }
  }

  /** Emit the latched notes as a chord, then release them. Does nothing if none are latched. */
  submitLatch(): void {
    if (this.latched.size === 0) return;
    const midis = [...this.latched].sort((a, b) => a - b);
    const source = this.lastSource === 'midi' ? 'onscreen' : this.lastSource;
    this.emit({ type: 'chord', midis, time: this.timers.now(), source });
    this.clearLatch();
  }

  clearLatch(): void {
    for (const midi of [...this.latched]) {
      const holders = this.holders.get(midi);
      for (const source of holders ? [...holders] : []) this.release(midi, source);
    }
    this.latched.clear();
    this.notifyState();
  }

  private capturesChords(source: InputSource): boolean {
    // In latch mode, UI notes become chords only via Submit; MIDI keys still use capture.
    return !this.latch || source === 'midi';
  }

  // -------------------------------------------------------------- configuration

  configureCapture(options: ChordCaptureOptions): void {
    this.chordCapture.configure(options);
  }

  setSequenceGap(ms: number): void {
    this.sequenceCapture.setGap(ms);
  }

  /** End the current melody now (drills will call this once enough notes are in). */
  flushSequence(): void {
    this.sequenceCapture.flush();
  }

  // ------------------------------------------------------------- subscriptions

  subscribe(listener: NoteEventListener): () => void {
    this.noteListeners.add(listener);
    return () => this.noteListeners.delete(listener);
  }

  onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  getState(): MidiServiceState {
    return {
      status: this.status,
      devices: this.devices(),
      selectedInputId: this.selectedInputId,
      listeningToAll: !this.isSelectedInputConnected(
        this.access ? [...this.access.inputs.values()].filter((i) => i.state === 'connected') : [],
      ),
      latch: this.latch,
      snapshot: this.snapshot(),
    };
  }

  snapshot(): HeldSnapshot {
    return {
      held: this.tracker.held(),
      sounding: this.tracker.sounding(),
      latched: [...this.latched].sort((a, b) => a - b),
      sustain: this.tracker.sustain,
    };
  }

  dispose(): void {
    for (const input of this.attached) input.onmidimessage = null;
    this.attached.clear();
    if (this.access) this.access.onstatechange = null;
    this.chordCapture.reset();
    this.sequenceCapture.reset();
    this.noteListeners.clear();
    this.stateListeners.clear();
  }

  private setStatus(status: MidiStatus): void {
    this.status = status;
    this.notifyState();
  }

  private emit(event: NoteEvent): void {
    for (const listener of this.noteListeners) listener(event);
  }

  private notifyState(): void {
    if (this.stateListeners.size === 0) return;
    const state = this.getState();
    for (const listener of this.stateListeners) listener(state);
  }
}
