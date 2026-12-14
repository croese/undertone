/**
 * Settings: MIDI device picker and monitor, the "press middle C" check, input and sound options, and
 * MIDI output (M3b: device, channel, where app playback goes, keyboard echo), and whether the browser
 * keeps your progress (persistent storage, M3b), backup and restore (M4), and clearing progress (M4b).
 * Changes save to IndexedDB automatically (settingsStore).
 */
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useServices } from '../app/useServices';
import { checkMiddleC, midiToSharpName, MIDDLE_C } from '../engine/midi';
import type { AudioStatus } from '../io/audio/AudioService';
import type { CaptureMode } from '../io/midi/types';
import {
  formatBytes,
  requestPersistence,
  storageInfo,
  type StorageInfo,
} from '../io/storage/persistence';
import { useInputStore } from '../state/inputStore';
import { type PlaybackOutput, useSettingsStore, type ThemeSetting } from '../state/settingsStore';
import { BackupSection } from '../ui/components/Backup/BackupSection';
import { ClearProgressSection } from '../ui/components/Backup/ClearProgressSection';
import { Button } from '../ui/components/Button';
import { MidiMonitor } from '../ui/components/MidiMonitor/MidiMonitor';
import { TapCalibration } from '../ui/components/Tap/TapCalibration';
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
        <div>
          <InputSection />
          <TapCalibration />
        </div>
        <div>
          <SoundSection />
          <MidiOutputSection />
          <StorageSection />
          <BackupSection />
          <ClearProgressSection />
          <AppearanceSection />
          <AboutSection />
        </div>
      </div>
    </>
  );
}

function MidiSection() {
  const { midi } = useServices();
  const { status, devices, listeningToAll, ignoredInputs, inputLoopsBack } = useInputStore(
    useShallow((s) => ({
      status: s.midiStatus,
      devices: s.devices,
      listeningToAll: s.listeningToAll,
      ignoredInputs: s.ignoredInputs,
      inputLoopsBack: s.inputLoopsBack,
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
              {listeningToAll
                ? ignoredInputs.length > 0
                  ? `. Listening to all of them except ${ignoredInputs.map((d) => d.name).join(', ')}, which is your MIDI output (so Undertone doesn’t hear itself).`
                  : '. Listening to all of them.'
                : '.'}
            </p>
          )}
          {inputLoopsBack ? (
            <p role="alert" className={styles.bad}>
              ⚠ This input is also your MIDI output, so what Undertone plays may come straight back
              as if you’d played it. Undertone ignores exact echoes, but a virtual port like the IAC
              Driver is best left out: choose your keyboard here, or “All connected devices”.
            </p>
          ) : null}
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

const PLAYBACK_CHOICES: [PlaybackOutput, string][] = [
  ['builtin', 'Built-in piano'],
  ['midi', 'MIDI output only'],
  ['both', 'Both'],
];

function MidiOutputSection() {
  const { midi, audio } = useServices();
  const { status, outputs, outputConnected } = useInputStore(
    useShallow((st) => ({
      status: st.midiStatus,
      outputs: st.outputs,
      outputConnected: st.outputConnected,
    })),
  );
  const s = useSettingsStore(
    useShallow((st) => ({
      midiOutputId: st.midiOutputId,
      midiOutputChannel: st.midiOutputChannel,
      playbackOutput: st.playbackOutput,
      midiEchoInput: st.midiEchoInput,
      set: st.set,
    })),
  );
  if (status !== 'ready') return null;
  const connected = outputs.filter((d) => d.state === 'connected');
  const rememberedMissing = s.midiOutputId !== null && !outputConnected;

  return (
    <section className={styles.card} aria-labelledby="midi-out-h">
      <h2 id="midi-out-h">MIDI output</h2>
      <p className={styles.muted}>
        Send what Undertone plays to a DAW or synth (for a DAW, use a virtual MIDI port such as the
        IAC Driver on macOS or loopMIDI on Windows).
      </p>
      <div className={styles.field}>
        <label htmlFor="midi-out-device">Output device</label>
        <select
          id="midi-out-device"
          value={s.midiOutputId ?? ''}
          onChange={(e) => {
            s.set({ midiOutputId: e.target.value === '' ? null : e.target.value });
          }}
        >
          <option value="">None</option>
          {connected.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
              {d.manufacturer ? ` (${d.manufacturer})` : ''}
            </option>
          ))}
          {rememberedMissing ? (
            <option value={s.midiOutputId ?? ''}>Previously chosen device (not connected)</option>
          ) : null}
        </select>
      </div>
      <div className={styles.field}>
        <label htmlFor="midi-out-channel">Channel</label>
        <select
          id="midi-out-channel"
          value={s.midiOutputChannel}
          onChange={(e) => {
            s.set({ midiOutputChannel: Number(e.target.value) });
          }}
        >
          {Array.from({ length: 16 }, (_, i) => i + 1).map((ch) => (
            <option key={ch} value={ch}>
              {ch}
            </option>
          ))}
        </select>
      </div>
      <fieldset className={styles.fieldset}>
        <legend className={styles.fieldLabel}>Questions, answers and widgets play on</legend>
        {PLAYBACK_CHOICES.map(([value, label]) => (
          <label key={value} className={styles.check}>
            <input
              type="radio"
              name="playback-output"
              value={value}
              checked={s.playbackOutput === value}
              onChange={() => {
                s.set({ playbackOutput: value });
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {rememberedMissing ? (
        <p className={styles.muted}>
          The chosen output isn’t connected, so playback uses the built-in piano for now.
        </p>
      ) : s.playbackOutput !== 'builtin' && s.midiOutputId === null ? (
        <p className={styles.muted}>
          Choose an output device; until then the built-in piano plays.
        </p>
      ) : null}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={s.midiEchoInput}
          onChange={(e) => {
            s.set({ midiEchoInput: e.target.checked });
          }}
        />
        Also send what I play to the MIDI output
      </label>
      {s.midiEchoInput ? (
        <p className={styles.muted}>
          If the output is the same keyboard you play, turn its Local Control off, or notes may
          sound twice or loop.
        </p>
      ) : null}
      <div className={styles.row}>
        <Button
          disabled={!outputConnected}
          onClick={() => {
            midi.sendNote(60, 90, s.midiOutputChannel);
            globalThis.setTimeout(() => {
              midi.sendNote(60, 0, s.midiOutputChannel);
            }, 600);
          }}
        >
          ▶ Send test note (C4)
        </Button>
        {outputConnected && s.playbackOutput !== 'builtin' ? (
          <Button
            onClick={() => {
              audio.playChord([60, 64, 67, 72]);
            }}
          >
            ▶ Play test chord on the output
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function StorageSection() {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let live = true;
    void storageInfo().then((i) => {
      if (live) setInfo(i);
    });
    return () => {
      live = false;
    };
  }, []);

  const ask = async () => {
    await requestPersistence();
    setAsked(true);
    setInfo(await storageInfo());
  };

  return (
    <section className={styles.card} aria-labelledby="storage-h">
      <h2 id="storage-h">Your progress</h2>
      <p className={styles.muted}>
        Progress is saved in this browser on this computer (IndexedDB), not online.
        {info?.usage !== undefined ? ` It uses ${formatBytes(info.usage)}.` : ''}
      </p>
      {info === null ? null : info.status === 'persisted' ? (
        <p className={styles.ok} role="status">
          ✓ Kept: the browser won’t clear it to free up disk space.
        </p>
      ) : info.status === 'unsupported' ? (
        <p role="status">This browser can’t promise to keep it if the disk gets full.</p>
      ) : (
        <>
          <p role="status">
            Not protected yet: if the disk gets very full, the browser may clear it.
            {asked
              ? ' The browser said no for now; Chrome and Edge agree once you use a site regularly or bookmark it.'
              : ''}
          </p>
          <Button
            onClick={() => {
              void ask();
            }}
          >
            Ask the browser to keep it
          </Button>
        </>
      )}
      <p className={styles.muted}>
        Clearing site data for this page deletes it, so download a backup now and then. Each web
        address keeps its own progress: to move to another one, download a backup here and restore
        it there.
      </p>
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

function AboutSection() {
  return (
    <section className={styles.card} aria-labelledby="about-h">
      <h2 id="about-h">About and credits</h2>
      <p className={styles.muted}>
        Undertone follows{' '}
        <a href="https://musictheory.pugetsound.edu/mt21c/MusicTheory.html">
          Music Theory for the 21st-Century Classroom
        </a>{' '}
        by Robert Hutchinson. Source code:{' '}
        <a href="https://github.com/croese/undertone">github.com/croese/undertone</a>.
      </p>
      <ul className={styles.muted}>
        <li>
          Code: <a href="https://github.com/croese/undertone/blob/main/LICENSE">MIT License</a>.
        </li>
        <li>
          Lessons: <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
          Sources are listed in each lesson’s Further reading.
        </li>
        <li>
          Piano sound:{' '}
          <a href="https://github.com/croese/undertone/blob/main/public/samples/piano/ATTRIBUTION.md">
            Salamander Grand Piano
          </a>{' '}
          by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>.
        </li>
      </ul>
    </section>
  );
}
