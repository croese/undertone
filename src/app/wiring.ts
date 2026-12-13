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
 *   IndexedDB ──load at startup──▶ progressStore (SRS items)
 */
import {
  AudioService,
  installUnlockOnFirstGesture,
  type AudioStatus,
} from '../io/audio/AudioService';
import { MidiService, type MidiServiceState } from '../io/midi/MidiService';
import { attachQwertyPiano } from '../io/midi/qwertyAdapter';
import { sameKey } from '../engine/key';
import { KeyTracker } from '../engine/keyTracker';
import { useInputStore } from '../state/inputStore';
import { useKeyStore } from '../state/keyStore';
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
      held: s.snapshot.held,
      sounding: s.snapshot.sounding,
      latched: s.snapshot.latched,
      sustain: s.snapshot.sustain,
      latch: s.latch,
    });
  };
  cleanups.push(midi.onStateChange(pushState));
  pushState(midi.getState());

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

  return () => {
    for (const c of cleanups) c();
    midi.dispose();
  };
}
