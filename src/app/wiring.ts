/**
 * Composition root: creates the services and connects them to the stores and the window.
 *
 * This is the one place where IO meets state, so MidiService and AudioService stay free of Zustand
 * (and easy to test) and the stores stay plain data. Data flow:
 *
 *   KeyStep / mouse / keyboard → MidiService ──NoteEvents──▶ inputStore (UI re-renders)
 *                                     │                └────▶ AudioService (if "play sound" is on)
 *                                     └────▶ KeyTracker ──▶ keyStore.detected (auto-detected key)
 *   settingsStore ──changes──▶ MidiService (device, capture mode) and the QWERTY adapter
 *   settingsStore + MIDI output state ──▶ AudioService's playback route (built-in, MIDI out, both)
 *   NoteEvents ──(if "send my playing" is on)──▶ MidiService output (keyboard echo)
 *   IndexedDB ──load at startup──▶ progressStore (SRS items)
 *   progressStore ──first saved session──▶ navigator.storage.persist() (keep the database)
 */
import {
  AudioService,
  installUnlockOnFirstGesture,
  type AudioStatus,
  type PlaybackRoute,
} from '../io/audio/AudioService';
import { MidiService, type MidiServiceState } from '../io/midi/MidiService';
import { attachQwertyPiano } from '../io/midi/qwertyAdapter';
import { requestPersistence } from '../io/storage/persistence';
import { sameKey } from '../engine/key';
import { KeyTracker } from '../engine/keyTracker';
import { useInputStore } from '../state/inputStore';
import { useKeyStore } from '../state/keyStore';
import { useCustomSetStore } from '../state/customSetStore';
import { useProgressStore } from '../state/progressStore';
import { useSettingsStore, type SettingsState } from '../state/settingsStore';

export interface Services {
  midi: MidiService;
  audio: AudioService;
}

export function createServices(): Services {
  return { midi: new MidiService(), audio: new AudioService() };
}

/** Audio can't play until a click or key press starts it (or retries after a failure). */
export function audioNeedsGesture(status: AudioStatus): boolean {
  return status === 'locked' || status === 'unavailable';
}

/**
 * Fetch Tone.js once the page is idle after the first render, so the first click can start audio
 * immediately instead of waiting for the download. Returns a canceller.
 */
export function preloadAudioWhenIdle(audio: AudioService, win: Window = window): () => void {
  const run = () => {
    void audio.preload();
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, { timeout: 2000 });
    return () => {
      win.cancelIdleCallback(id);
    };
  }
  const id = win.setTimeout(run, 200);
  return () => {
    win.clearTimeout(id);
  };
}

/**
 * Where app playback goes. "MIDI out" without a connected output falls back to the built-in piano, so
 * drills never go silent because a device was unplugged.
 */
export function playbackRoute(
  output: SettingsState['playbackOutput'],
  outputConnected: boolean,
  midi: MidiService,
  channel: number,
): PlaybackRoute {
  const toMidi = outputConnected && output !== 'builtin';
  return {
    builtIn: !toMidi || output === 'both',
    sink: toMidi
      ? {
          noteOn: (m, v, ch) => {
            midi.sendNote(m, v, ch ?? channel);
          },
          noteOff: (m, ch) => {
            midi.sendNote(m, 0, ch ?? channel);
          },
        }
      : null,
  };
}

/** Wire everything up. Returns a disposer (used by tests and hot module reload). */
export function connectServices({ midi, audio }: Services, win: Window = window): () => void {
  const input = useInputStore.getState();
  const cleanups: (() => void)[] = [];

  // --- MidiService state → inputStore, and audio note-offs when notes stop sounding
  let prevSounding = new Set<number>();
  const pushState = (s: MidiServiceState) => {
    const now = new Set(s.snapshot.sounding);
    for (const m of prevSounding) if (!now.has(m)) audio.noteOff(m);
    prevSounding = now;
    input.patch({
      midiStatus: s.status,
      devices: s.devices,
      listeningToAll: s.listeningToAll,
      outputs: s.outputs,
      outputConnected: s.outputConnected,
      ignoredInputs: s.ignoredInputs,
      inputLoopsBack: s.inputLoopsBack,
      held: s.snapshot.held,
      sounding: s.snapshot.sounding,
      latched: s.snapshot.latched,
      sustain: s.snapshot.sustain,
      latch: s.latch,
    });
  };
  cleanups.push(midi.onStateChange(pushState));
  pushState(midi.getState());

  // --- Playback route: rebuilt when the settings or the output's connection change
  let routeKey = '';
  const updateRoute = () => {
    const { playbackOutput, midiOutputChannel } = useSettingsStore.getState();
    const connected = midi.outputConnected;
    const key = `${playbackOutput}/${String(midiOutputChannel)}/${String(connected)}`;
    if (key === routeKey) return;
    routeKey = key;
    const route = playbackRoute(playbackOutput, connected, midi, midiOutputChannel);
    audio.setPlaybackRoute(route);
    input.patch({ playbackToMidi: route.sink !== null });
  };
  cleanups.push(midi.onStateChange(updateRoute));

  // --- Note events → event log, and audio note-ons
  cleanups.push(
    midi.subscribe((event) => {
      input.logEvent(event);
      if (event.type === 'noteOn' && useSettingsStore.getState().playInputSound) {
        audio.noteOn(event.midi, event.velocity);
        // MIDI input isn't a user gesture, so it can't start audio by itself: ask for a click.
        if (event.source === 'midi' && audioNeedsGesture(audio.currentStatus)) {
          input.patch({ soundBlocked: true });
        }
      }
    }),
  );

  // --- Keyboard echo to MIDI out (optional: a keyboard that is both input and output could loop)
  cleanups.push(
    midi.subscribe((event) => {
      const { midiEchoInput, midiOutputChannel: ch } = useSettingsStore.getState();
      if (!midiEchoInput) return;
      if (event.type === 'noteOn') midi.sendNote(event.midi, event.velocity, ch);
      else if (event.type === 'noteOff') midi.sendNote(event.midi, 0, ch);
      else if (event.type === 'sustain') midi.sendSustain(event.down, ch);
    }),
  );

  // --- Note-ons → key detection (shared by the Live Namer and the dock's spelling)
  const tracker = new KeyTracker();
  cleanups.push(
    midi.subscribe((event) => {
      if (event.type !== 'noteOn') return;
      const next = tracker.add(event.midi, event.time);
      const { detected, setDetected } = useKeyStore.getState();
      if (next && !(detected && sameKey(detected, next))) setDetected(next);
    }),
  );

  // --- Settings → services
  const applySettings = (s: SettingsState, prev?: SettingsState) => {
    if (!prev || s.midiInputId !== prev.midiInputId) midi.selectInput(s.midiInputId);
    if (!prev || s.captureMode !== prev.captureMode || s.holdMs !== prev.holdMs) {
      midi.configureCapture({ mode: s.captureMode, holdMs: s.holdMs });
    }
    if (prev && s.playInputSound !== prev.playInputSound && !s.playInputSound) audio.releaseAll();
    if (prev && s.qwertyEnabled !== prev.qwertyEnabled && !s.qwertyEnabled) {
      midi.releaseSource('qwerty');
    }
    if (!prev || s.midiOutputId !== prev.midiOutputId) midi.selectOutput(s.midiOutputId);
    // Echo turned off or the channel changed: end notes sent on the old setting.
    if (
      prev &&
      ((prev.midiEchoInput && !s.midiEchoInput) || s.midiOutputChannel !== prev.midiOutputChannel)
    ) {
      midi.stopOutput();
    }
    updateRoute();
  };
  applySettings(useSettingsStore.getState());
  cleanups.push(useSettingsStore.subscribe(applySettings));

  // --- Audio status → inputStore; unlock audio on the first click or key press
  cleanups.push(
    audio.onStatusChange((audioStatus) => {
      input.patch({
        audioStatus,
        ...(audioNeedsGesture(audioStatus) ? {} : { soundBlocked: false }),
      });
    }),
  );
  cleanups.push(installUnlockOnFirstGesture(audio, win));
  cleanups.push(preloadAudioWhenIdle(audio, win));

  // --- Computer keyboard as piano
  cleanups.push(
    attachQwertyPiano(win, midi, {
      isEnabled: () => useSettingsStore.getState().qwertyEnabled,
      getBase: () => useInputStore.getState().qwertyBase,
      setBase: (qwertyBase) => {
        input.patch({ qwertyBase });
      },
    }),
  );

  void midi.init();
  // Progress (SRS items) for Home's "Review due" and the practice pages.
  void useProgressStore.getState().load();
  void useCustomSetStore.getState().load();

  // --- Once there's progress worth keeping (a session is saved), ask the browser not to clear it when
  // the disk runs low. Once per app start; Settings → Storage shows the result and can ask again.
  let askedToPersist = false;
  cleanups.push(
    useProgressStore.subscribe((s, prev) => {
      if (askedToPersist || !prev.loaded) return; // not the initial load
      if (s.items !== prev.items || s.focusSessions !== prev.focusSessions) {
        askedToPersist = true;
        void requestPersistence();
      }
    }),
  );

  return () => {
    for (const c of cleanups) c();
    midi.dispose();
  };
}
