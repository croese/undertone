# Undertone — Architecture

How the app is put together. This describes the system **as built**; sections not yet implemented are
marked *planned*. The coding agent keeps this file current (see `docs/PLAN.md` §10).
For *what* to build and *when*, see `docs/PLAN.md`. For *why* things changed, see `docs/DECISIONS.md`.
For a guided, plain-language walkthrough of each area, see `docs/guides/` (one per area; linked below as they're written).

_Last checked against code: — (not yet built)_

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
| Engine | `src/engine/` | `tonal` only | React, DOM, browser APIs, anything else in `src/` |
| IO | `src/io/` | engine, Tone.js, Web MIDI | React components, exercises |
| Exercises | `src/exercises/` | engine | io directly (gets input via events/props) |
| SRS & state | `src/srs/`, `src/state/` | engine types | UI |
| UI | `src/ui/`, `src/pages/` | everything above | — (but no theory logic in components) |
| Content | `src/content/` | (data only; MDX may import widgets) | — |

Rules:
- **Engine is pure and deterministic.** Generators receive an injected RNG so tests are repeatable.
- **All note input goes through one event stream.** MIDI, on-screen piano and computer keyboard all
  produce the same `NoteEvent`s; nothing downstream knows which device was used.
- **UI never calls `tonal` directly**; it uses the engine's types and functions.

---

## 3. Modules

### Engine (`src/engine/`)
Core types: `Pitch` (letter + accidental + octave; middle C = C4 = MIDI 60), `SpelledInterval`,
`KeyContext`, `ChordId`. Modules: pitch, spelling, interval, scale, key, chord, roman, rhythm;
*planned:* voiceLeading (rule checker), postTonal (set theory, twelve-tone).
- `spelling.ts` resolves MIDI numbers to spelled pitches using: the expected answer (in drills), else the
  key context + chord structure + fewest accidentals. See PLAN §5.

### IO (`src/io/`)
- **MidiService** — device list/selection, hot-plug, held-note tracking, sustain (CC64), chord capture
  (on release / on hold), sequence capture with timestamps, latency offset, optional MIDI output.
  Also hosts the on-screen-piano and computer-keyboard adapters, which emit the same events.
- **AudioService** — Tone.js sampler (bundled piano samples) with synth fallback; audio unlock on first
  gesture; routes playback to MIDI out when enabled.

```ts
type NoteEvent =
  | { type: 'noteOn'; midi: number; velocity: number; time: number; source: InputSource }
  | { type: 'noteOff'; midi: number; time: number; source: InputSource }
  | { type: 'chord'; midis: number[]; time: number; source: InputSource }      // from chord capture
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
| `settingsStore` | devices, sound, capture mode, display options, latency | yes (IndexedDB) |
| `inputStore` | held notes, connected devices, MIDI availability; updated by MidiService | no |
| `sessionStore` | current drill session: question, answer in progress, results | no |
| `progressStore` | thin cache over IndexedDB for SRS, attempts, mistakes | yes |

Components read stores via selectors (`useInputStore(s => s.held)`) to avoid needless re-renders.
Services (MidiService, AudioService) write to stores; the engine never touches them.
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
- Components: `Staff` (VexFlow, display), `StaffEntry` (input), `PianoKeyboard`, `CircleOfFifths`,
  `Metronome`, feedback panel, …
- Widgets: lesson-ready combinations of components (e.g. Interval Explorer).
- Pages: Home, Course map, Lesson, Drill, Practice, Weak Spots, Sandbox, Settings.

### Content (`src/content/`)
- `lessons/chNN/*.mdx` — lesson text with embedded widgets; links to the book's section.
- `drills/*.json` — drill definitions.
- `examples/` — public-domain/original musical examples (MusicXML/ABC/JSON).
- `curriculum.ts` — chapter → sections → lessons → drills map; drives the course map and placement test.

---

## 4. Key flows

**Answering a drill (play mode):**
1. Runner asks the generator for a question (seeded RNG) and renders it (staff + keyboard).
2. User plays on KeyStep → MidiService → `chord`/`sequence` event → drill input handler.
3. `check()` compares by pitch where spelling isn't the skill; displays the expected spelling.
4. Result → feedback panel (notated answer, audio), SRS update, mistake log if wrong.

**Live Namer (sandbox):** held notes → `identifyChord(midis, key)` → spelled pitches + symbol + Roman
numeral + alternative readings → staff, keyboard and labels update.

**MIDI export:** any notated state → engine note list → `@tonejs/midi` → .mid download.

---

## 5. Storage (IndexedDB)

| Store | Key | Contents |
|---|---|---|
| `settings` | singleton | MIDI devices, latency offset, sound, capture mode, display options |
| `srsItems` | drillId + tier | FSRS card state |
| `attempts` | auto | drillId, mode, correct, time taken, date |
| `mistakes` | auto | drillId, expected, given, confusion key, date |
| `placement` | chapter/skill | placed-out flags |
| `customDrills` | id | user-made drill sets (same JSON format) |

Schema changes need a version bump and a migration.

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
| Scaffold, MidiService, AudioService, on-screen/QWERTY input (M0) | planned |
| Engine core, Staff, StaffEntry, Live Namer (M1) | planned |
| Exercise framework, drill data, SRS, mistakes, Practice today, fundamentals drills (M2) | planned |
| Chords, functional ear training, Weak Spots, MIDI export/out (M3) | planned |
| Lessons, course map, placement test, custom sets (M4) | planned |
| Rhythm (M5) | planned |
| Harmony (M6) | planned |
| Voice-leading checker (M7) | planned |
| Analysis & form (M8) | planned |
| Jazz & post-tonal (M9) | planned |
