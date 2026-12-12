# Undertone — Architecture

How the app is put together. This describes the system **as built**; sections not yet implemented are
marked *planned*. The coding agent keeps this file current (see `docs/PLAN.md` §10).
For *what* to build and *when*, see `docs/PLAN.md`. For *why* things changed, see `docs/DECISIONS.md`.
For a guided, plain-language walkthrough of each area, see `docs/guides/` (one per area; linked below as they're written).

_Last checked against code: 2026-12-12 (end of M0)_

---

## 1. Overview

A single-page web app (Vite + React + TypeScript) that runs locally in the browser. No server, no accounts.
Everything (theory logic, audio, MIDI, progress) runs client-side; progress is stored in IndexedDB.

```mermaid
flowchart TB
  subgraph Input
    MIDI[KeyStep / any MIDI device]
    OSK[On-screen piano]
    QWERTY[Computer keyboard]
    STAFFIN[Staff entry / clicks]
  end

  subgraph IO["io/ (browser APIs)"]
    MidiSvc[MidiService]
    AudioSvc[AudioService]
  end

  subgraph Core["engine/ (pure TS)"]
    Engine[pitch · spelling · interval · scale · key · chord · roman · rhythm · voiceLeading · postTonal]
  end

  subgraph App
    Ex[exercises/ framework + generators]
    Drills[(content/drills JSON)]
    Lessons[(content/lessons MDX)]
    SRS[srs/ scheduler]
    Store[(state/ IndexedDB: progress, mistakes, settings)]
    UI[ui/ components + widgets · pages/]
  end

  MIDI --> MidiSvc
  OSK --> MidiSvc
  QWERTY --> MidiSvc
  MidiSvc -- NoteEvents --> UI
  STAFFIN --> UI
  UI --> Ex
  Drills --> Ex
  Lessons --> UI
  Ex --> Engine
  UI --> Engine
  Ex --> SRS
  Ex --> Store
  SRS --> Store
  UI --> AudioSvc
  AudioSvc -- optional MIDI out --> MidiOut[DAW / synth]
```

---

## 2. Layers and dependency rules

| Layer | Folder | May depend on | Must not depend on |
|---|---|---|---|
| Engine | `src/engine/` | nothing (pure TypeScript) | React, DOM, browser APIs, anything else in `src/` |
| IO | `src/io/` | engine, Tone.js, Web MIDI | React components, exercises |
| Exercises | `src/exercises/` | engine | io directly (gets input via events/props) |
| SRS & state | `src/srs/`, `src/state/` | engine types | UI |
| UI | `src/ui/`, `src/pages/` | everything above | — (but no theory logic in components) |
| App (composition root) | `src/app/` | everything | — (creates services, wires them to stores, defines routes) |
| Content | `src/content/` | (data only; MDX may import widgets) | — |

State may import **types** from `io/` (e.g. `CaptureMode`, `MidiDeviceInfo`): type-only imports, no runtime
dependency. The engine rule is enforced by ESLint (`no-restricted-imports` on `src/engine/**`).

Rules:
- **Engine is pure and deterministic.** Generators receive an injected RNG so tests are repeatable.
- **All note input goes through one event stream.** MIDI, on-screen piano and computer keyboard all
  produce the same `NoteEvent`s; nothing downstream knows which device was used.
- **All theory goes through the engine.** Components never compute intervals, spellings or chord names themselves.
- **Services don't know about stores.** `src/app/wiring.ts` subscribes to MidiService/AudioService and
  writes to the stores, and pushes settings changes back into the services. Components read state from
  stores and call service *actions* through `useServices()` (React context).

---

## 3. Modules

### Engine (`src/engine/`)
Pure TypeScript, no dependencies (`tonal` was dropped in M1, see DECISIONS.md). Middle C = C4 = MIDI 60.
Guide: [guides/engine.md](guides/engine.md).

*Built (M0–M1):*
| Module | What it does |
|---|---|
| `midi.ts` | MIDI number helpers (pitch class, octave, black keys, sharp-spelled names, middle-C check). |
| `pitch.ts` | `Pitch` (letter + accidental + octave) and `PitchName` (no octave); pitch ↔ MIDI, staff steps, all spellings of a MIDI note, parsing/formatting (♯ ♭ 𝄪 𝄫), the line of fifths. |
| `interval.ts` | `SpelledInterval` (number + quality); `intervalBetween` (by staff position, so C–D♯ = A2), `transpose`, inversion, names ("M3", book style "+4"). |
| `scale.ts` | Scales as interval lists (major, three minors, modes, pentatonics, blues, bebop, whole-tone, octatonic); scale-degree names. |
| `key.ts` | `KeyContext`; signatures by line-of-fifths arithmetic; relative/parallel keys; a key's note collection (minor includes raised 6̂/7̂); key from a degree name; Krumhansl–Kessler key finding. |
| `chord.ts` | Chord templates, lead-sheet symbols (parse + print), close voicing, and `identifyChord`: every reading of a note set, spelled from the key and ranked. |
| `roman.ts` | Diatonic Roman numerals with figured-bass inversions (chromatic functions in M6). |
| `spelling.ts` | MIDI → spelled pitches from context (PLAN §5 strategy 2): chord structure first, else the key's diatonic note, else the conventional chromatic spelling. |
| `notation.ts` | Clefs (treble, bass, alto, tenor), staff positions ↔ pitches (using the key signature), ledger lines, which accidentals to print, the grand-staff split. |
| `namer.ts` | The Live Namer's analysis: one note (scale degree), an interval, or a chord with inversion, Roman numeral and other readings. |
| `keyTracker.ts` | Auto-detects the key from recent notes: fading pitch-class weights + `estimateKey`, with a margin so it doesn't flicker. |

Tests sit next to each module; `book.test.ts` runs the book fixtures in `tests/fixtures/book/`.

*Planned:* rhythm (M5), voiceLeading (M7), postTonal (M9). Chromatic Roman numerals (M6).

### IO (`src/io/`)
- **MidiService** (`io/midi/MidiService.ts`) — Web MIDI access and status, device list/selection (a missing
  remembered device falls back to all inputs), hot-plug (stuck notes released on unplug), message decoding
  (`midiMessage.ts`: note on/off, velocity-0 = off, CC64 sustain, all-notes-off, any channel). Accepts the
  same `press`/`release` calls from the on-screen piano and the computer keyboard. Tracks held vs. sounding
  notes (`noteTracker.ts`), runs chord capture (`chordCapture.ts`: on release / on hold) and sequence
  capture (`sequenceCapture.ts`), and owns **latch mode** (toggle keys, then Submit). A note held by two
  sources is released only when both let go. *Planned:* latency calibration (M5), MIDI output (M3).
- **Computer keyboard** — `qwerty.ts` (pure mapping by `KeyboardEvent.code`) and `qwertyAdapter.ts`
  (window listeners → MidiService; Z/X octave, Enter/Escape for latch, release-all on window blur).
- **AudioService** (`io/audio/AudioService.ts`) — lazy-loads Tone.js; `PolySynth` while loading or if
  samples fail, then a `Sampler` with the bundled Salamander samples (`public/samples/piano/`, A0–C8 in
  minor thirds). `unlock()` must run in a user gesture; `installUnlockOnFirstGesture` does it on the first
  pointer/key press (and keeps listening until audio has started). `preload()` imports Tone.js after the first
  render and starts loading the samples, so `unlock()` can call `Tone.start()` synchronously inside the gesture
  and the first note is piano. Notes that can't play yet (audio locked or samples loading) are queued and start
  once possible, if still held; the synth is used only if samples fail or take over 1 s after audio starts. Never rejects: status becomes `unavailable` and a later
  call retries. MIDI input isn't a user gesture: a MIDI note while audio is locked sets `inputStore.soundBlocked`
  and the dock shows a "click anywhere to turn on sound" prompt.
  *Planned:* route playback to MIDI out (M3).

```ts
type NoteEvent =
  | { type: 'noteOn'; midi: number; velocity: number; time: number; source: InputSource }
  | { type: 'noteOff'; midi: number; time: number; source: InputSource }
  | { type: 'sustain'; down: boolean; time: number; source: InputSource }      // CC64 pedal
  | { type: 'chord'; midis: number[]; time: number; source: InputSource }      // chord capture or latch Submit
  | { type: 'sequence'; notes: { midi: number; time: number }[]; source: InputSource };
type InputSource = 'midi' | 'onscreen' | 'qwerty';
```

### Exercises (`src/exercises/`)
- `framework/` — `Exercise<Q, A>` interface (generate / render / check), session runner, scoring,
  feedback. Modes: read, write, hear, play.
- `generators/` — one code module per question type (e.g. `interval.identify`).
- Drills are **data**: JSON in `src/content/drills/` names a generator + parameters + difficulty tiers,
  validated with zod at load time. User-made sets use the same format.

### App state (`src/state/`) — Zustand
| Store | Holds | Persisted |
|---|---|---|
| `settingsStore` | MIDI input id, "play sound for my keyboard", capture mode + hold ms, QWERTY on/labels, theme; *planned:* latency | yes (IndexedDB) |
| `inputStore` | MIDI status, devices, held/sounding/latched notes, sustain, latch, QWERTY octave, audio status, `soundBlocked` (MIDI note arrived while audio locked), event log (last 40), last chord/sequence; written by `app/wiring.ts` | no |
| `keyStore` | the key in use: `chosen` (Sandbox key selector) and `detected` (KeyTracker in `app/wiring.ts`); `selectCurrentKey` = chosen ?? detected ?? C major. Used by the Live Namer and the dock's spelling (M1) | no |
| `sessionStore` | current drill session: question, answer in progress, results | no |
| `progressStore` | thin cache over IndexedDB for SRS, attempts, mistakes | yes |

Components read stores via selectors (`useInputStore(s => s.held)`, or `useShallow` for several fields) to
avoid needless re-renders. Services feed the stores through `app/wiring.ts`; the engine never touches them.
Persisted stores use Zustand's `persist` middleware with a Dexie adapter (`state/dexieStorage.ts`); they
start with defaults and hydrate asynchronously.
Local component UI state uses `useState`.

### Styling
CSS Modules (`Component.module.css` next to each component). Design tokens as CSS custom properties in
`src/ui/styles/tokens.css`, with light/dark themes via a `data-theme` attribute. Global styles are
limited to `src/ui/styles/` (reset, tokens, base typography).

### SRS, progress and mistakes (`src/srs/`, `src/state/`)
- SRS item = drill id × difficulty tier, scheduled with `ts-fsrs` behind a `Scheduler` interface.
- Mistakes logged as confusions (expected → given) for the Weak Spots page and targeted drills.
- Practice-today builder mixes due reviews, weak spots and new material.

### UI (`src/ui/`, `src/pages/`)
- *Built (M0):* `AppShell` (header, nav, MIDI indicator, banner, piano dock), `PianoKeyboard`
  (presentational; pointer events per pointer id → multi-touch and glide; latch toggles), `KeyboardDock`
  (piano connected to MidiService, latch controls, sound prompt), `SoundPrompt`, `MidiBanner`, `MidiMonitor`, `Button`.
- *Built (M1):* `Staff` (VexFlow drawing of treble/bass/alto/tenor/grand staffs with key signatures; VexFlow is
  loaded on demand by `loadStaffRenderer.ts`, and only `renderStaff.ts` imports it), `StaffEntry` (write notes by
  click, keys or playing; editing rules in the pure reducer `entryModel.ts`, input mapping in `entryInput.ts`),
  `RomanNumeral` (stacked figured bass), `KeySelect`, `LiveNamer/NamerReadout`. Guide: [guides/notation.md](guides/notation.md).
- *Planned:* `CircleOfFifths`, `Metronome`, feedback panel, …
- Widgets: lesson-ready combinations of components (e.g. Interval Explorer).
- Pages: Home, Course map, Lesson, Drill, Practice, Weak Spots, Sandbox, Settings.

### Content (`src/content/`)
- `lessons/chNN/*.mdx` — lesson text with embedded widgets; links to the book's section.
- `drills/*.json` — drill definitions.
- `examples/` — public-domain/original musical examples (MusicXML/ABC/JSON).
- `curriculum.ts` — chapter → sections → lessons → drills map; drives the course map and placement test.

---

## 4. Key flows

**Pressing a key (M0):**
1. KeyStep sends `[0x90, 60, 100]` → `MIDIInput.onmidimessage` → `parseMidiMessage` → `MidiService.press(60, 'midi')`.
   (The on-screen piano and computer keyboard call `press(…, 'onscreen' | 'qwerty')` directly.)
2. MidiService updates its `NoteTracker`, emits `noteOn`, feeds sequence + chord capture, and notifies state listeners.
3. `app/wiring.ts`: logs the event in `inputStore`, plays it via AudioService (if "play sound" is on), and patches
   `held`/`sounding` → `PianoKeyboard` re-renders the key. On release, notes that stop sounding get `audio.noteOff`.

**Answering a drill (play mode):**
1. Runner asks the generator for a question (seeded RNG) and renders it (staff + keyboard).
2. User plays on KeyStep → MidiService → `chord`/`sequence` event → drill input handler.
3. `check()` compares by pitch where spelling isn't the skill; displays the expected spelling.
4. Result → feedback panel (notated answer, audio), SRS update, mistake log if wrong.

**Live Namer (sandbox, M1):** `inputStore.sounding` (+ latched notes) → `nameNotes(midis, key)` (engine/namer.ts:
`identifyChord` → spelled pitches, symbol, inversion, Roman numeral, other readings) → `Staff` (grand staff) and
`NamerReadout`. The key comes from `keyStore`: the user's choice, or `KeyTracker`'s guess from recent `noteOn`
events (run in `app/wiring.ts`). The dock's "Playing:" line spells with the same key.

**Writing on the staff (StaffEntry, M1):** click → `hitTest` against the layout the renderer reported → `toggleAt`
action → `entryReducer` (pitch from `pitchAtPosition`, using the key signature) → `onChange(columns)`. Keys map to
actions in `entryInput.ts`; played chords arrive as MidiService `chord` events and are spelled with `spellNotes`.
While a StaffEntry has focus, the QWERTY adapter ignores keys from inside it (`data-note-entry`).

**MIDI export:** any notated state → engine note list → `@tonejs/midi` → .mid download.

---

## 5. Storage (IndexedDB)

| Store | Key | Contents |
|---|---|---|
| `settings` | store name (`"settings"`) | `{ id, state, version }`: the settingsStore data and its schema version (built, Dexie schema v1) |
| `srsItems` | drillId + tier | FSRS card state |
| `attempts` | auto | drillId, mode, correct, time taken, date |
| `mistakes` | auto | drillId, expected, given, confusion key, date |
| `placement` | chapter/skill | placed-out flags |
| `customDrills` | id | user-made drill sets (same JSON format) |

The database is `undertone`, defined in `src/state/db.ts` with Dexie. Only `settings` exists so far (v1); the other
tables arrive with M2. Schema changes need a new `db.version(n)` and, if rows change shape, an `.upgrade()`.
A persisted store's own shape changes bump its `persist` `version` and add a `migrate`.

---

## 6. Extending the app

- **New drill using an existing generator:** add a JSON file in `src/content/drills/`. No code.
- **New question type:** add a generator in `src/exercises/generators/`, register it, add engine tests.
- **New chapter:** add book-exercise fixtures → engine support → generators → drill JSON → MDX lessons →
  entries in `curriculum.ts` → placement test items.

---

## 7. Build & delivery pipeline

```mermaid
flowchart LR
  A[Edit code] --> B[pre-commit: lint-staged, typecheck, related tests]
  B --> C[commit-msg: commitlint]
  C --> D[pre-push: npm run check + e2e]
  D --> E[GitHub CI: quality · unit · build · e2e]
  E --> F[PR into main, user tests & merges]
  F --> G[user pushes v* tag]
  G --> H[release.yml: check, build, zip, GitHub Release]
```
Local hooks and CI call the same npm scripts (`check` is the full gate). Details: PLAN §10a.

## 8. Status

| Area | Status |
|---|---|
| Scaffold, MidiService, AudioService, on-screen/QWERTY input (M0) | **built** (latency calibration → M5, MIDI out → M3) |
| Engine core, Staff, StaffEntry, Live Namer (M1) | **built** (chromatic Roman numerals → M6; rhythm in StaffEntry → M5; multi-voice → M7) |
| Exercise framework, drill data, SRS, mistakes, Practice today, fundamentals drills (M2) | planned |
| Chords, functional ear training, Weak Spots, MIDI export/out (M3) | planned |
| Lessons, course map, placement test, custom sets (M4) | planned |
| Rhythm (M5) | planned |
| Harmony (M6) | planned |
| Voice-leading checker (M7) | planned |
| Analysis & form (M8) | planned |
| Jazz & post-tonal (M9) | planned |
