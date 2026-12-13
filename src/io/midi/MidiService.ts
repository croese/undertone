/**
 * MidiService: the single entry point for note input (PLAN §5, ARCHITECTURE §3 "IO").
 *
 * - Talks to Web MIDI: requests access, lists inputs, follows hot-plug, decodes messages.
 * - Accepts the same presses from the on-screen piano and the computer keyboard (`press`/`release`),
 *   so every source produces identical `NoteEvent`s.
 * - Tracks held/sounding notes (with the sustain pedal), runs chord and sequence capture, and owns
 *   latch mode (click keys on, then Submit).
 * - MIDI output (M3b): lists outputs and sends notes to the chosen one (a DAW or synth). Which sounds go
 *   there is decided in `app/wiring.ts` (app playback via AudioService's route; keyboard echo optional).
 * - Loopback protection: a virtual port (the macOS IAC Driver, loopMIDI) is an output *and* an input of the
 *   same name, so everything sent comes straight back. When listening to all inputs, the input that is the
 *   chosen output's port is skipped. If it's chosen explicitly (a keyboard with its own sound is also one
 *   port both ways, and you may want both), it's used and Settings warns; either way, incoming notes that
 *   repeat what was just sent (within ECHO_WINDOW_MS) are dropped as echoes.
 *
 * It knows nothing about React or the stores; `src/app/wiring.ts` connects it to them. That keeps it
 * testable with a fake `navigator.requestMIDIAccess`.
 */
import { ChordCapture, DEFAULT_HOLD_MS, type ChordCaptureOptions } from './chordCapture';
import { type MidiMessage, parseMidiMessage } from './midiMessage';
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
  outputs: MidiDeviceInfo[];
  /** `null` = no MIDI output. */
  selectedOutputId: string | null;
  /** The chosen output is connected, so sends go somewhere. */
  outputConnected: boolean;
  /** Inputs skipped while listening to all: they're the chosen output's own port (loopback). */
  ignoredInputs: MidiDeviceInfo[];
  /** The explicitly chosen input is the chosen output's port: what's sent may come back (Settings warns). */
  inputLoopsBack: boolean;
  latch: boolean;
  snapshot: HeldSnapshot;
}

type StateListener = (state: MidiServiceState) => void;

const DEFAULT_UI_VELOCITY = 96;

/**
 * An incoming message that repeats one sent this recently is taken as the output's echo. A virtual port
 * echoes within a millisecond; a hardware MIDI-thru loop within a few. Pressing the very note the app just
 * played, this quickly, is unlikely enough.
 */
export const ECHO_WINDOW_MS = 50;

/** What makes two messages "the same" for echo matching (null: never an echo). */
function echoKey(msg: MidiMessage): string | null {
  switch (msg.kind) {
    case 'noteOn':
      return `on/${String(msg.channel)}/${String(msg.note)}`;
    case 'noteOff':
      return `off/${String(msg.channel)}/${String(msg.note)}`;
    case 'sustain':
      return `pedal/${String(msg.channel)}/${String(msg.down)}`;
    default:
      return null;
  }
}

function samePort(a: MIDIPort, b: MIDIPort): boolean {
  return (a.name ?? '') === (b.name ?? '') && (a.manufacturer ?? '') === (b.manufacturer ?? '');
}

export class MidiService {
  private status: MidiStatus = 'pending';
  private access: MIDIAccess | null = null;
  private selectedInputId: string | null = null;
  private attached = new Set<MIDIInput>();
  private selectedOutputId: string | null = null;
  /** Notes sent to the output and not yet ended, as "channel/midi", so they can be stopped. */
  private readonly sentNotes = new Set<string>();
  /** Recently sent messages (echo key, time), to drop them if they come back in. */
  private recentlySent: { key: string; at: number }[] = [];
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
    if (!this.output()) this.sentNotes.clear(); // the output went away: nothing to stop there
    this.notifyState();
  }

  private devices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    return [...this.access.inputs.values()].map(deviceInfo);
  }

  // ---------------------------------------------------------------- MIDI output

  /** Send to one output by id, or to none with `null`. Notes still sounding on the old one are ended. */
  selectOutput(id: string | null): void {
    if (id === this.selectedOutputId) return;
    this.stopOutput();
    this.selectedOutputId = id;
    this.attachInputs(); // the loopback input to skip may change
    this.notifyState();
  }

  /** The chosen output's port, connected or not (its input twin is skipped either way). */
  private chosenOutputPort(): MIDIOutput | null {
    if (!this.access || this.selectedOutputId === null) return null;
    return this.access.outputs.get(this.selectedOutputId) ?? null;
  }

  private isLoopback(input: MIDIInput): boolean {
    const out = this.chosenOutputPort();
    return out !== null && samePort(input, out);
  }

  /** Send bytes and remember them for echo detection. */
  private send(out: MIDIOutput, bytes: number[]): void {
    // Remember before sending: a loopback may deliver the echo before send() returns.
    const key = echoKey(parseMidiMessage(bytes));
    if (key !== null) {
      const now = this.timers.now();
      this.recentlySent = this.recentlySent.filter((m) => now - m.at <= ECHO_WINDOW_MS);
      this.recentlySent.push({ key, at: now });
    }
    out.send(bytes);
  }

  /** True (and forgotten) if this incoming message is the echo of one just sent. */
  private isEcho(msg: MidiMessage): boolean {
    const key = echoKey(msg);
    if (key === null || this.recentlySent.length === 0) return false;
    const now = this.timers.now();
    const i = this.recentlySent.findIndex((m) => m.key === key && now - m.at <= ECHO_WINDOW_MS);
    if (i < 0) return false;
    this.recentlySent.splice(i, 1);
    return true;
  }

  private output(): MIDIOutput | null {
    if (!this.access || this.selectedOutputId === null) return null;
    const out = this.access.outputs.get(this.selectedOutputId);
    return out?.state === 'connected' ? out : null;
  }

  get outputConnected(): boolean {
    return this.output() !== null;
  }

  /** Note on (velocity > 0) or off (velocity 0) on a channel 1–16. Does nothing without an output. */
  sendNote(midi: number, velocity: number, channel = 1): void {
    const out = this.output();
    if (!out) return;
    const ch = channelByte(channel);
    const key = `${String(ch)}/${String(midi)}`;
    if (velocity > 0) {
      this.send(out, [0x90 | ch, midi, Math.min(127, Math.round(velocity))]);
      this.sentNotes.add(key);
    } else {
      this.send(out, [0x80 | ch, midi, 0]);
      this.sentNotes.delete(key);
    }
  }

  /** Sustain pedal (CC64) on the output. */
  sendSustain(down: boolean, channel = 1): void {
    const out = this.output();
    if (out) this.send(out, [0xb0 | channelByte(channel), 64, down ? 127 : 0]);
  }

  /** End every note this service started on the output, and lift the pedal on those channels. */
  stopOutput(): void {
    const out = this.output();
    if (out) {
      const channels = new Set<number>();
      for (const key of this.sentNotes) {
        const [ch, midi] = key.split('/').map(Number) as [number, number];
        this.send(out, [0x80 | ch, midi, 0]);
        channels.add(ch);
      }
      for (const ch of channels) this.send(out, [0xb0 | ch, 64, 0]);
    }
    this.sentNotes.clear();
  }

  private attachInputs(): void {
    const connected = this.access
      ? [...this.access.inputs.values()].filter((i) => i.state === 'connected')
      : [];
    // A remembered device that isn't plugged in falls back to "all inputs" so the app still hears you.
    const listenToAll = !this.isSelectedInputConnected(connected);
    // Listening to all: skip the chosen output's own port, or the app would hear itself.
    const wanted = new Set(
      connected.filter((i) => (listenToAll ? !this.isLoopback(i) : i.id === this.selectedInputId)),
    );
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
    if (this.isEcho(msg)) return; // our own output coming back in (loopback)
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
      outputs: this.access ? [...this.access.outputs.values()].map(deviceInfo) : [],
      selectedOutputId: this.selectedOutputId,
      outputConnected: this.outputConnected,
      ...this.loopbackState(),
      latch: this.latch,
      snapshot: this.snapshot(),
    };
  }

  private loopbackState(): Pick<MidiServiceState, 'ignoredInputs' | 'inputLoopsBack'> {
    const connected = this.access
      ? [...this.access.inputs.values()].filter((i) => i.state === 'connected')
      : [];
    const all = !this.isSelectedInputConnected(connected);
    return {
      ignoredInputs: all ? connected.filter((i) => this.isLoopback(i)).map(deviceInfo) : [],
      inputLoopsBack:
        !all && connected.some((i) => i.id === this.selectedInputId && this.isLoopback(i)),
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
    this.stopOutput();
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

function deviceInfo(port: MIDIInput | MIDIOutput): MidiDeviceInfo {
  return {
    id: port.id,
    name: port.name ?? 'Unknown device',
    manufacturer: port.manufacturer ?? '',
    state: port.state,
  };
}

/** Channel 1–16 → the low nibble of a status byte (0–15). */
function channelByte(channel: number): number {
  return Math.min(16, Math.max(1, Math.round(channel))) - 1;
}
