/**
 * Settings: MIDI device picker and monitor, the "press middle C" check, input and sound options.
 * Changes save to IndexedDB automatically (settingsStore).
 */
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useServices } from '../app/useServices';
import { checkMiddleC, midiToSharpName, MIDDLE_C } from '../engine/midi';
import type { AudioStatus } from '../io/audio/AudioService';
import type { CaptureMode } from '../io/midi/types';
import { useInputStore } from '../state/inputStore';
import { useSettingsStore, type ThemeSetting } from '../state/settingsStore';
import { Button } from '../ui/components/Button';
import { MidiMonitor } from '../ui/components/MidiMonitor/MidiMonitor';
import styles from './Page.module.css';

const AUDIO_STATUS_TEXT: Record<AudioStatus, string> = {
  locked:
    'Off until your first click or key press: browsers require one, and playing a MIDI keyboard doesn’t count.',
  loading: 'Loading piano samples… (a simple synth plays meanwhile)',
  sampler: 'Piano samples loaded.',
  'synth-fallback': 'Piano samples failed to load; using the built-in synth.',
  unavailable: 'Sound couldn’t start in this browser. Press “Play test chord” to try again.',
};

export function SettingsPage() {
  return (
    <>
      <h1>Settings</h1>
      <div className={styles.grid}>
        <div>
          <MidiSection />
          <MiddleCCheck />
        </div>
        <MidiMonitor />
      </div>
      <div className={styles.grid}>
        <InputSection />
        <div>
          <SoundSection />
          <AppearanceSection />
        </div>
      </div>
    </>
  );
}

function MidiSection() {
  const { midi } = useServices();
  const { status, devices, listeningToAll } = useInputStore(
    useShallow((s) => ({
      status: s.midiStatus,
      devices: s.devices,
      listeningToAll: s.listeningToAll,
    })),
  );
  const midiInputId = useSettingsStore((s) => s.midiInputId);
  const set = useSettingsStore((s) => s.set);
  const connected = devices.filter((d) => d.state === 'connected');
  const rememberedMissing = midiInputId !== null && !connected.some((d) => d.id === midiInputId);

  return (
    <section className={styles.card} aria-labelledby="midi-h">
      <h2 id="midi-h">MIDI keyboard</h2>
      {status === 'unsupported' ? (
        <p>This browser has no Web MIDI. Use Chrome or Edge to connect a MIDI keyboard.</p>
      ) : status === 'denied' ? (
        <div className={styles.row}>
          <p className={styles.bad}>✕ MIDI access was blocked.</p>
          <Button
            onClick={() => {
              void midi.init();
            }}
          >
            Retry
          </Button>
        </div>
      ) : status === 'pending' ? (
        <p>Waiting for MIDI permission…</p>
      ) : (
        <>
          <div className={styles.field}>
            <label htmlFor="midi-device">Input device</label>
            <select
              id="midi-device"
              value={midiInputId ?? ''}
              onChange={(e) => {
                set({ midiInputId: e.target.value === '' ? null : e.target.value });
              }}
            >
              <option value="">All connected devices</option>
              {connected.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.manufacturer ? ` (${d.manufacturer})` : ''}
                </option>
              ))}
              {rememberedMissing ? (
                <option value={midiInputId}>Previously chosen device (not connected)</option>
              ) : null}
            </select>
          </div>
          {connected.length === 0 ? (
            <p className={styles.muted}>
              No MIDI devices connected. Plug one in; it appears here without reloading.
            </p>
          ) : (
            <p className={styles.muted}>
              {connected.length} device{connected.length === 1 ? '' : 's'} connected
              {listeningToAll ? '. Listening to all of them.' : '.'}
            </p>
          )}
          {rememberedMissing ? (
            <p className={styles.muted}>
              Your chosen device isn’t connected, so Undertone is listening to all devices.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function MiddleCCheck() {
  const { midi } = useServices();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<number | null>(null);

  useEffect(() => {
    if (!checking) return;
    return midi.subscribe((e) => {
      if (e.type !== 'noteOn') return;
      setResult(e.midi);
      setChecking(false);
    });
  }, [checking, midi]);

  const check = result === null ? null : checkMiddleC(result);

  return (
    <section className={styles.card} aria-labelledby="midc-h">
      <h2 id="midc-h">Middle C check</h2>
      <p className={styles.muted}>
        Undertone calls middle C <strong>C4</strong> (MIDI note {MIDDLE_C}), as the book does. Some
        keyboards label it C3. Octave numbers are always read from the MIDI note, so no setup is
        needed. This is just a sanity check.
      </p>
      <div className={styles.row}>
        <Button
          variant="primary"
          onClick={() => {
            setResult(null);
            setChecking(true);
          }}
          disabled={checking}
        >
          {checking ? 'Press middle C now…' : 'Start check'}
        </Button>
      </div>
      {check && result !== null ? (
        <p role="status" className={check.isMiddleC ? styles.ok : styles.bad}>
          {check.isMiddleC
            ? `✓ That’s middle C (C4, MIDI ${MIDDLE_C}).`
            : check.isC
              ? `✕ You pressed ${midiToSharpName(result)}, ${Math.abs(check.octaveOffset)} octave${
                  Math.abs(check.octaveOffset) === 1 ? '' : 's'
                } ${check.octaveOffset < 0 ? 'below' : 'above'} middle C. If you meant middle C, your keyboard’s octave shift is probably set; that’s fine, Undertone always shows the true pitch.`
              : `✕ You pressed ${midiToSharpName(result)} (MIDI ${result}), not a C.`}
        </p>
      ) : null}
    </section>
  );
}

function InputSection() {
  const s = useSettingsStore(
    useShallow((st) => ({
      playInputSound: st.playInputSound,
      captureMode: st.captureMode,
      holdMs: st.holdMs,
      qwertyEnabled: st.qwertyEnabled,
      showQwertyLabels: st.showQwertyLabels,
      set: st.set,
    })),
  );

  return (
    <section className={styles.card} aria-labelledby="input-h">
      <h2 id="input-h">Input</h2>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={s.playInputSound}
          onChange={(e) => {
            s.set({ playInputSound: e.target.checked });
          }}
        />
        Play sound for my keyboard (MIDI, on-screen and computer keys)
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={s.qwertyEnabled}
          onChange={(e) => {
            s.set({ qwertyEnabled: e.target.checked });
          }}
        />
        Use the computer keyboard as a piano
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={s.showQwertyLabels}
          disabled={!s.qwertyEnabled}
          onChange={(e) => {
            s.set({ showQwertyLabels: e.target.checked });
          }}
        />
        Show computer-key labels on the piano
      </label>

      <fieldset className={styles.fieldset}>
        <legend className={styles.fieldLabel}>Chord capture</legend>
        {(
          [
            ['release', 'On release: submit when all keys are let go'],
            ['hold', 'On hold: submit when the same keys are held for a moment'],
          ] as [CaptureMode, string][]
        ).map(([mode, label]) => (
          <label key={mode} className={styles.check}>
            <input
              type="radio"
              name="capture-mode"
              value={mode}
              checked={s.captureMode === mode}
              onChange={() => {
                s.set({ captureMode: mode });
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {s.captureMode === 'hold' ? (
        <div className={styles.field}>
          <label htmlFor="hold-ms">Hold time (ms)</label>
          <input
            id="hold-ms"
            type="number"
            min={100}
            max={2000}
            step={50}
            value={s.holdMs}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v >= 100 && v <= 2000) s.set({ holdMs: v });
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

function SoundSection() {
  const { audio } = useServices();
  const audioStatus = useInputStore((s) => s.audioStatus);
  return (
    <section className={styles.card} aria-labelledby="sound-h">
      <h2 id="sound-h">Sound</h2>
      <p className={styles.muted}>{AUDIO_STATUS_TEXT[audioStatus]}</p>
      <Button
        onClick={() => {
          void audio.unlock().then(() => {
            audio.playChord([60, 64, 67, 72]);
          });
        }}
      >
        ▶ Play test chord (C major)
      </Button>
    </section>
  );
}

function AppearanceSection() {
  const theme = useSettingsStore((s) => s.theme);
  const set = useSettingsStore((s) => s.set);
  return (
    <section className={styles.card} aria-labelledby="look-h">
      <h2 id="look-h">Appearance</h2>
      <div className={styles.field}>
        <label htmlFor="theme">Theme</label>
        <select
          id="theme"
          value={theme}
          onChange={(e) => {
            set({ theme: e.target.value as ThemeSetting });
          }}
        >
          <option value="system">Match system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
    </section>
  );
}
