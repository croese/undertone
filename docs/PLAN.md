# Undertone — Implementation Plan

**Undertone**: an interactive, locally-run web app for learning music theory, following the curriculum of
*Music Theory for the 21st-Century Classroom* by Robert Hutchinson
(https://musictheory.pugetsound.edu/mt21c/MusicTheory.html).

This document is the handoff spec for the implementing agent. Read `docs/ARCHITECTURE.md` alongside it.
Work milestone by milestone.
**After each milestone, stop and hand back a runnable build for the user to try** before continuing.

---

## 1. Product summary

Three layers, sharing one theory engine:

1. **Lessons** — short, original explanations per book section, each with embedded interactive widgets
   (click/play/hear). Each lesson links to the matching section of the book for the full text.
2. **Drills** — procedurally generated exercises with immediate feedback and spaced repetition.
   Every drill supports up to three modes: **See** (notation-based), **Hear** (ear training),
   **Play** (answer on a MIDI keyboard or on-screen keyboard).
3. **Sandbox** — always-available tools: live chord/interval/key namer, circle of fifths,
   scale & chord explorer, progression player.

### Core principle: notation and ear are equal partners
Notation is not just a display — the user must practise **reading** and **writing** it throughout.
- Every prompt, answer and feedback is shown on a staff (as well as the keyboard), in all modes, unless a drill
  deliberately hides it (e.g. pure ear tests — the answer is still notated in the feedback).
- Every topic that can be notated gets **read** drills (staff → name/play) *and* **write** drills
  (description or sound → enter it on the staff), not only multiple choice.
- Hear-mode answers can be given by notating them (dictation), not only by buttons or playing them back.
- Notation conventions themselves are taught and drilled: clefs, ledger lines, accidentals, key and time
  signatures, stems, beaming, dots/ties, rests, and spacing (book ch. 1, 4, 4.6).

Primary input device: MIDI keyboard (the user owns an Arturia KeyStep 37 — 37 keys, USB class-compliant).
**The app must be fully usable with no MIDI device** — every drill and tool works with mouse/touch and
the computer keyboard. Input options, all emitting the same note events as MIDI:
- **On-screen piano** (mouse/touch, multi-touch on tablets), with a **latch mode** for chords: click keys
  to toggle them on, then press Submit (Enter). Holding several keys at once with a mouse isn't possible.
- **Computer keyboard as piano** (DAW-style: A W S E D F T G Y H U J K = one octave from C; Z/X shift
  the octave), with a visible key-label overlay. Chords: hold several keys, or use latch mode.
- **Rhythm tapping** on the spacebar (or any piano key) with the same latency calibration.
- StaffEntry and multiple-choice inputs need no instrument at all.

### Goals (v1)
- Runs locally: `npm install && npm run dev` (and a built version via `npm run build && npm run preview`).
- Cover the book's content progressively (see §8), starting with fundamentals.
- MIDI input is first-class from milestone 0.
- No accounts, no server. Progress stored in the browser (IndexedDB).

### Non-goals (v1) — roadmap items (§11)
Accounts/sync, mobile-optimized UI, packaged desktop app, visual polish beyond clean & usable.

---

## 2. Tech stack (decided — don't re-litigate)

| Concern | Choice | Notes |
|---|---|---|
| Build | **Vite** | |
| Language | **TypeScript** (strict) | |
| UI | **React** | Functional components + hooks |
| Routing | **React Router** | |
| Styling | **CSS Modules** (built into Vite) | One `Component.module.css` per component; shared design tokens (colors, spacing, type, z-index) as CSS custom properties in `src/ui/styles/tokens.css`, with light/dark themes. No Tailwind, no CSS-in-JS, no UI component library. |
| App state | **Zustand** | Small stores per concern (§3 `state/`). Components subscribe with selectors so fast MIDI updates only re-render what changes. Persisted stores (settings) sync to IndexedDB. Local UI state stays in `useState`. |
| Theory logic | **`tonal`** (npm) | Notes, intervals, chords, scales, keys, Roman numerals. Wrap it — never call it directly from UI (see §4). |
| Notation | **VexFlow** | Programmatic rendering; needed for interactive staff input later |
| Audio | **Tone.js** | `Sampler` with locally bundled piano samples (Salamander Grand, CC-BY — include attribution) + `PolySynth` fallback |
| MIDI | **Web MIDI API** (native) | `navigator.requestMIDIAccess()` |
| Lessons content | **MDX** (`@mdx-js/rollup`) | Lessons can embed React widgets |
| Persistence | **IndexedDB** via `idb-keyval` or `dexie` | |
| Spaced repetition | **`ts-fsrs`** | Behind an interface so it can be swapped |
| MIDI file export | **`@tonejs/midi`** | Write .mid files for use in a DAW |
| Drill data validation | **`zod`** | Validates the drill definition files (§6) |
| Tests | **Vitest** (unit), **Playwright** (a few smoke tests) | |
| Lint/format | ESLint + Prettier | |

**Browser support:** Chrome and Edge fully (Web MIDI). Firefox may work after its MIDI permission prompt.
Safari has no Web MIDI → on-screen keyboard only. Show a clear banner when MIDI is unavailable.
Web MIDI requires a secure context; `localhost` qualifies.

---

## 3. Repository layout

```
undertone/
  public/
    samples/piano/           # bundled piano samples (+ LICENSE/attribution)
  src/
    engine/                  # PURE TypeScript, no React, no DOM. 100% unit-tested.
      pitch.ts               # Pitch type, MIDI<->pitch, spelling
      spelling.ts            # enharmonic spelling resolver (§5)
      interval.ts
      scale.ts
      key.ts
      chord.ts               # chord identification from pitch sets, inversions
      roman.ts               # Roman numeral analysis
      rhythm.ts
      voiceLeading/          # rule checker (milestone 7)
      postTonal/             # set theory, 12-tone (milestone 9)
    io/
      midi/                  # MidiService, device selection, note/chord capture
      audio/                 # AudioService (Tone.js wrapper)
    ui/
      components/            # Staff, Keyboard, CircleOfFifths, Metronome, etc.
      widgets/               # interactive lesson widgets built from components
    exercises/
      framework/             # Exercise interface, runner, scoring, feedback
      generators/            # one file per drill type (code)
    srs/                     # scheduler wrapper, review queue
    content/
      drills/                # drill definitions as data (JSON) — see §6
      lessons/               # MDX, one folder per chapter: ch01/, ch02/...
      curriculum.ts          # chapter/section/lesson/drill map
    pages/                   # Home, CourseMap, Lesson, Drill, Sandbox, Settings
    state/                   # Zustand stores: settingsStore, inputStore (held notes, devices),
                             # sessionStore (current drill), progressStore (IndexedDB-backed)
    app/                     # composition root: services ↔ stores wiring, router (added in M0)
    test/                    # test helpers (fake Web MIDI, manual timers); unit tests sit next to code
  tests/
  docs/
    PLAN.md                  # this file: what to build, in what order
    ARCHITECTURE.md          # how the app is built: kept current by the agent (§10)
    DECISIONS.md             # agent's decision log (§10)
    guides/                  # "how it works" explainers per area, for the user (§10b)
    SOURCES.md               # content sources, licenses, allowed use (§8)
    assets/                  # logo-light.svg, logo-dark.svg, icon.svg, icon-512.png (provided)
  AGENTS.md                  # short pointer for coding agents → docs/
  .github/
    copilot-instructions.md  # same pointer, for VS Code Copilot
    workflows/ci.yml         # quality, unit, build, e2e jobs (§10a)
    workflows/release.yml    # CD: checks, build, GitHub Release with zip on v* tags
    pull_request_template.md
    ISSUE_TEMPLATE/          # bug report, theory error
    dependabot.yml
  .husky/                    # pre-commit, commit-msg, pre-push hooks
  .gitignore  .gitattributes  .nvmrc  commitlint.config.js
  README.md
  CHANGELOG.md
  LICENSE
```

---

## 4. Core engine (src/engine)

The engine is the foundation; everything else depends on it. It must be pure, deterministic
(accept an injected RNG for generators), and thoroughly tested.

### Core types
```ts
type Letter = 'C'|'D'|'E'|'F'|'G'|'A'|'B';
interface Pitch { letter: Letter; accidental: number; octave: number } // accidental: -2..+2
// Middle C = C4 = MIDI 60 (scientific pitch notation, matching the book).

interface SpelledInterval { number: number; quality: 'P'|'M'|'m'|'A'|'d'|'AA'|'dd' }
interface KeyContext { tonic: Pitch /*octave ignored*/; mode: 'major'|'minor' }
interface ChordId {
  root: Pitch; quality: string;        // 'maj','min','dim','aug','dom7','maj7','min7','hdim7','dim7', sus, etc.
  inversion: number; bass: Pitch;
  symbol: string;                       // lead-sheet symbol, e.g. "E♭/G"
  roman?: string;                       // given a KeyContext, e.g. "V6/5", "V7/V"
  figuredBass?: string;
}
```

### Required functions (non-exhaustive)
- `midiToPitchCandidates(midi): Pitch[]` — all reasonable spellings (≤ double accidentals).
- `pitchToMidi(pitch)`, `pitchClass(pitch)`.
- `intervalBetween(a: Pitch, b: Pitch): SpelledInterval` (spelling-aware; C–D♯ ≠ C–E♭).
- `transpose(p: Pitch, i: SpelledInterval, dir)`.
- `scale(tonic, type)` — major, natural/harmonic/melodic minor, modes, pentatonics, blues, bebop, whole-tone, octatonic.
- `keySignature(key)`, `keyFromSignature(sharpsOrFlats, mode)`.
- `identifyChord(pitches | midiNotes, key?): ChordId[]` — ranked candidates.
- `romanNumeral(chord, key)` — incl. secondary functions, mixture, N6, It/Fr/Ger+6.

Use `tonal` internally where it helps, but expose only these types. Write tests from the book's
practice exercises where possible (answers are in the book's Appendix A).

---

## 5. MIDI input and the enharmonic-spelling problem

### Octave is NOT ambiguous
A MIDI note number encodes exact pitch including octave (60 = middle C). The KeyStep's octave
buttons change the note numbers it sends, so the app always knows the true octave. No user
calibration needed. (Some manufacturers *label* middle C as C3 — the app always displays C4 = 60.
Settings page shows "Press middle C" as a sanity check only.)

### Spelling IS ambiguous
MIDI 63 could be D♯4 or E♭4. Resolve with three strategies, in this order:

1. **Expected-answer matching (drills).** When the drill knows the target (e.g. "play V7 in B♭"),
   compare **pitch classes / MIDI numbers** for correctness, then **display the expected spelling**.
   No ambiguity reaches the user.
2. **Context inference (sandbox / free play).** `spelling.ts` picks the best spelling given:
   - the current `KeyContext` (prefer diatonic spellings; then the conventional chromatic spellings:
     raised 4̂/♭7̂/♭6̂/♭3̂/♭2̂ per common usage),
   - chord structure (prefer the spelling that makes a stack of thirds from the detected root),
   - fewest accidentals as a tiebreaker.
   With no key set, infer a key from recent notes (simple key-finding: Krumhansl profiles over a rolling window) or default to C.
   Expose ambiguity in the UI where it's pedagogically meaningful — e.g. a held
   G–B–D–F could be shown as "G7 — or, as Ger+6 in B: G–B–D–E♯" (book ch. 21, 23).
3. **Explicit spelling (when spelling *is* the skill).** For "spell this chord/interval/scale" drills,
   input is two-step: play the pitches, then confirm spelling via on-screen ♯/♭/♮ toggles per note
   (or computer-keyboard shortcuts), or type note names. Plain clicking on the staff is also accepted.

### MidiService requirements
- List inputs; remember the selected device; handle hot-plug (`onstatechange`).
- Treat note-on with velocity 0 as note-off. Track held notes. Support sustain (CC64).
- **Chord capture modes** (setting): *on release* (submit when all keys are released after ≥1 press)
  and *on hold* (submit when the same set is held ≥ N ms, default 300). Group onsets within ~60 ms as simultaneous.
- **Sequence capture** for melodies/scales: ordered note-ons, with timestamps.
- **Latency calibration** for rhythm drills (tap along to clicks; store offset).
- Emit events to the rest of the app; on-screen keyboard emits the *same* events.
- Optionally echo MIDI input to the audio engine (setting: "play sound for my keyboard").
- **MIDI output** (setting): send everything the app plays to a chosen MIDI output (e.g. a DAW or
  hardware synth via a virtual MIDI port) instead of, or as well as, the built-in sounds.

---

## 6. Exercise framework

```ts
interface Exercise<Q, A> {
  id: string;                    // e.g. "interval.identify"
  chapter: number; skills: string[];
  modes: ('read'|'write'|'hear'|'play')[];   // read = staff→answer; write = enter on staff
  difficulty: DifficultyParams;  // generator-specific (ranges, allowed qualities, clefs, keys…)
  generate(rng, difficulty): Q;
  render(q, mode): ReactNode;    // prompt UI
  inputKind: 'multipleChoice'|'noteSet'|'noteSequence'|'staffEntry'|'text'|'rhythmTap';
  check(q, answer: A): { correct: boolean; partial?: number; feedback: Feedback };
}
```
- `Feedback` explains *why* (e.g. "You played a major 6th (C–A); a minor 6th is C–A♭"), plays
  the correct answer, and highlights it on staff + keyboard.
- Feedback always renders the correct answer on the staff, plus the user's answer (with differences
  marked) when it was entered as notes.
- Runner: sessions of N questions, streaks, accuracy, response time.
- Each (exercise id × difficulty tier) is an SRS item; the Home page offers a "Review due" queue
  mixing skills.
- Difficulty ramps automatically within a session based on accuracy.

### Drills defined as data
Generators are code; **drills are data**. A drill definition (JSON in `src/content/drills/`, validated
with zod) references a generator and sets its parameters, e.g.:
```json
{ "id": "intervals.m6-M6-treble", "title": "Minor vs. major 6ths", "chapter": 5,
  "generator": "interval.identify", "modes": ["read","write","hear","play"],
  "params": { "qualities": ["m6","M6"], "clefs": ["treble"], "direction": ["up","down"] },
  "tiers": [ { "params": { "range": ["C4","C5"] } }, { "params": { "range": ["G3","E6"] } } ] }
```
Adding chapters or custom practice sets should mostly mean adding JSON, not code. Users can create and
save their own sets (stored locally; import/export as JSON files).

### Mistake tracking
Every wrong answer is logged as a structured **confusion** (expected vs. given, e.g. `m6→M6`, `F♯→G♭`,
`IV→ii6`, `treble-clef line E→G`), with the drill, mode and date. The app:
- builds **targeted drills** for the most frequent recent confusions (e.g. a drill pitting just m6 vs. M6);
- shows a **Weak Spots** page with the top confusions per topic and trends over time.

### Daily Practice
A one-click **Practice today** session (default 15 min, adjustable): roughly 50% due SRS reviews,
30% weak-spot drills, 20% the next new material on the course path. It mixes modes (read/write/hear/play)
so notation and ear get equal time. Shows a simple practice streak/calendar.

### Placement test
An optional adaptive diagnostic (~10 min) at first launch (and available any time from the course map).
It samples each chapter's core skills, moving forward while the user succeeds and stopping when they don't.
Topics passed are marked "placed out": they skip the lessons but stay in SRS with long intervals for light review.

---

## 7. Ear training approach

Ear training is integrated into each topic (the **Hear** mode of a drill), not a separate silo.

1. **Functional / scale-degree hearing is the core.** Establish a key with a short cadence
   (I–IV–V–I), then play a note or chord; the user identifies the scale degree / Roman numeral
   (or plays it back). This is the most useful skill for composing and producing.
2. **Intervals** — melodic (up/down) and harmonic; answer by button or by playing it back.
3. **Chord quality** — triads, then sevenths, then extended/altered (jazz chapter).
4. **Scales & modes** — identify by sound.
5. **Cadences & progressions** — identify cadence type; then short progressions by Roman numeral.
6. **Melodic dictation** — 2–8 notes in a key; answer by playing it back **or notating it on the staff**
   (pitch and, at higher levels, rhythm: deferred from M5 to M6, see §9).
7. **Rhythm** — hear a rhythm, tap it back on any key (uses latency calibration) **or write it in notation**.
8. **Harmonic dictation** (M10, see §9) — notate bass line + Roman numerals for a short progression.

Settings: instrument sound, tempo, fixed vs. random key, number of replays allowed,
"reference pitch" button.

---

## 8. Curriculum → feature mapping

Every drill below gets Read and Write variants wherever the material can be notated (§1 principle).

| Ch | Topic | Lesson widgets | Drills (Read / Write / Hear / Play) |
|---|---|---|---|
| 1 | Pitch, notation, registers, accidentals, enharmonics | Staff+keyboard linked view, clef switcher | Name note (treble/bass/alto/tenor), play note, register ID |
| 2 | Half/whole steps, major scale, key signatures | Scale builder, circle of fifths | Identify/write key sig, play major scale |
| 3 | Minor scales, minor keys, scale-degree names | Minor-form toggler | Minor key sigs, scale forms by ear, degree names |
| 4 | Rhythm & meter | Metronome, beat-grid, tuplets | Identify meter, tap rhythms, fix notation errors |
| 5 | Intervals | Interval explorer, inversion visualizer | Identify/write/play/hear intervals |
| 6 | Triads, lead-sheet symbols, inversions, sus | Live chord namer | Identify/spell/play/hear triads |
| 7 | Roman numerals, cadences | Diatonic chord ladder, cadence player | RN identification, cadence ID by ear |
| 8 | Seventh chords | Seventh-chord explorer | Identify/spell/play/hear 7ths |
| 9 | Progression & function | Harmonic flowchart, progression builder | Function ID, complete-the-progression, progressions by ear |
| 10 | Non-chord tones | Annotated melody over chords | Label NCTs |
| 11 | Melodic analysis | Motive transformer (inversion, retrograde, augmentation…) | Identify transformation |
| 12 | Popular forms (verse-chorus, AABA, 12-bar blues) | Form timeline player | Identify form sections |
| 13 | Phrases, sentence, period | Phrase diagrammer | Classify period types |
| 14 | Accompaniment textures, clave | Pattern player (Alberti, son clave, tresillo…) | Identify texture/pattern by ear |
| 15 | Contrast between sections | Element comparison view | (analysis prompts) |
| 16 | Figured bass | Figure ↔ inversion converter | Realize/identify figures |
| 17–18 | Secondary dominants & diminished | Tonicization visualizer | Identify/spell/play V/x, vii°7/x |
| 19 | Mode mixture | Parallel-key borrow palette | Identify borrowed chords |
| 20 | Neapolitan | N6 in context | Identify/spell/play |
| 21 | Augmented sixths | It/Fr/Ger builder; enharmonic Ger+6 ↔ V7 | Identify/spell/play/hear |
| 22–23 | Modulation, enharmonic modulation | Pivot-chord finder (two-key RN view) | Find pivot, name new key |
| 24–25 | Binary/ternary, sonata, rondo | Form diagram + annotated playback | Classify forms |
| 26–29 | Voice leading (triads, 7ths, NCTs, chromatic) | 4-part staff entry + live rule checker | Write/fix progressions; checker flags parallels, spacing, doubling, range, resolution |
| 30 | Species counterpoint, invention, fugue | Cantus firmus + counterpoint entry with checker | 1st–5th species exercises |
| 31 | Jazz theory | Chord-symbol parser, guide-tone voicer, chord-scale table | Jazz chord ID/spell/play, ii–V–I by ear |
| 32 | Impressionism, extended tonality | Quartal/quintal/polychord builder | Identify sonorities |
| 33 | Set theory | Pitch-class clock, normal/prime form calculator, interval vector | Compute forms, Forte numbers, Tn/TnI |
| 34 | Serialism | 12-tone matrix generator | Identify row forms |
| 35 | Minimalism | Phase-shifting & additive-process players | (listening/exploration) |

**Musical examples:** do not include copyrighted recordings or transcriptions of copyrighted songs
(the book references pop songs). Use public-domain repertoire (e.g. Bach chorales, Mozart, folk tunes)
encoded as MusicXML/ABC/JSON, or original examples. Examples live in the lessons and the other files in `src/content/`.

### Content sources & licensing
The Puget Sound book is the **backbone** (chapter order, topic list) but is terse in places, so lessons
draw on several open sources. Keep the full list in **`docs/SOURCES.md`**: title, URL, license,
allowed use. Starting list:

| Source | License | Allowed use |
|---|---|---|
| Hutchinson, *Music Theory for the 21st-Century Classroom* (Puget Sound) | GNU FDL | Structure + links only. Don't copy or adapt its text (GFDL doesn't mix cleanly with CC BY-SA). |
| Gotham et al., *Open Music Theory* v2 (viva.pressbooks.pub/openmusictheory) | CC BY-SA 4.0 | **Main supplement.** May adapt text/examples with attribution. |
| Schmidt-Jones, *Understanding Basic Music Theory* | CC BY | May adapt with attribution (fundamentals). |
| Mount, *Fundamentals, Function, and Form* (+ workbook) | CC BY-NC 4.0 | Reference + links only (keeps commercial options open). |
| Acevedo & Rush, *Music Theory 21c* | CC BY-NC-SA 4.0 | Reference + links only. |
| Rush, *Music Theory for Musicians and Normal People* | CC BY-NC-ND 4.0 | Links only. |
| Wikipedia | CC BY-SA 4.0 | May adapt with attribution; verify against a textbook. |
| musictheory.net, teoria.com, etc. | Copyrighted | Links only. |

**How to write each lesson:**
1. Read the Puget Sound section, then the matching sections in 2–3 other sources.
2. Write an **original** explanation that's fuller where the backbone is terse. Aim for: the core idea,
   the reasoning behind it (why it works), step-by-step methods, common shortcuts or mnemonics,
   common mistakes, and worked examples. Key signatures, for example, should cover the order of
   sharps and flats, how to identify a key quickly, relative major/minor, and the circle of fifths.
3. Structure: **Core** (what you need) → **Deeper dive** (optional, collapsible) → interactive widget →
   try-it drill → **Further reading** (links to every source's matching section, any license).
4. Facts and concepts are free to use; only wording is protected. When a passage is adapted from a CC BY or
   CC BY-SA source, credit it in a footnote on that lesson (author, title, link, license, "adapted").
5. Never copy text from NC/ND or copyrighted sources, even with credit.
6. Where sources disagree (terminology, conventions), pick one, note the alternatives in the lesson, and log it in DECISIONS.md.

**Licenses for the project:** code **MIT**; lesson content (`src/content/lessons/`) **CC BY-SA 4.0**
(required for adapting OMT/Wikipedia; compatible with CC BY). Put both in the repo
(`LICENSE` for code, `src/content/LICENSE` for content) and explain the split in the README. Confirm with the user.

---

## 9. Milestones

Each milestone ends with: all tests passing, CI green, `npm run dev` works, README updated with what
to try, a short "How to test this milestone" checklist for the user, a "How it works" walkthrough and
updated guides (§10b), and a pull request (§10a).

### M0 — Scaffold & I/O smoke test
- Repo setup per §10a: `.gitignore`, `.gitattributes`, `.nvmrc`, PR/issue templates, Dependabot.
- Quality gate per §10a: npm scripts (`check` etc.), husky + lint-staged + commitlint hooks,
  `ci.yml` and `release.yml` workflows, CI badge. **Accept:** a deliberately failing lint error or
  test is blocked by the local hook *and* fails CI on a test branch; then revert it. A test tag on a branch
  (e.g. `v0.0.1-test`, deleted afterwards) produces a release with a working zip.
- Vite + React + TS + ESLint/Prettier + Vitest + router; app shell with nav (Home, Course, Sandbox, Settings).
- Branding: README header uses `docs/assets/logo-light.svg` / `logo-dark.svg` via a `<picture>` element; copy `docs/assets/icon.svg` to `public/favicon.svg` (it adapts to light/dark) and `icon-512.png` to `public/` for PWA/touch icons; show the logo in the app header.
- MidiService + Settings page: device picker, live MIDI monitor, "press middle C" check, MIDI-unavailable banner.
- AudioService: bundled piano sampler + synth fallback; audio unlock on first user gesture.
- On-screen keyboard component (3+ octaves, scrollable, highlights held notes from MIDI or mouse).
- Computer-keyboard-as-piano mapping and on-screen latch mode (§1 input options).
- **Accept:** pressing KeyStep keys lights the on-screen keyboard and (optionally) plays sound; with
  MIDI unplugged, the same works via mouse and computer keyboard.
- Throughout all milestones: every drill's acceptance test must also pass **without MIDI**.

### M1 — Engine core + Sandbox v1
- **Tests first:** before implementing each engine module, encode the relevant practice exercises from
  the book (answers in Appendix A, ch. 1–8) as test fixtures (`tests/fixtures/book/chNN.json`), then
  implement until they pass.
- `engine/` pitch, spelling, interval, scale, key, chord, roman — with extensive unit tests.
- Staff component (VexFlow): treble/bass/alto/tenor/grand staff, key signatures, note display.
- **StaffEntry component** (built now, reused everywhere): click/tap to place notes on lines and spaces,
  keyboard shortcuts (letter keys, arrows, ♯/♭/♮), MIDI entry (play a note → it appears, spelled by
  §5 rules, user can respell), add/remove accidentals, chords (stacked notes), undo. Rhythm values
  are added in M5; multi-voice in M7.
- **Sandbox: Live Namer** — hold notes on KeyStep → shows notes on grand staff, chord symbol,
  inversion, RN in selected key, alternative interpretations; interval shown for 2 notes.
- Key selector (manual + auto-detect).
- **Accept:** holding E♭–G–B♭ in key B♭ shows "E♭ — IV"; in key G♯ minor context D♯ spellings appear.

### M2 — Exercise framework + fundamentals drills (Ch. 1, 2, 3, 5)
- Exercise interface, runner, feedback panel, session summary.
- Drill definition format + loader + validation (§6 "Drills defined as data"); all M2 drills defined this way.
- Progress store (IndexedDB) + SRS wrapper + "Review due" on Home.
- Mistake logging (§6) from the first drill onward (the Weak Spots UI comes in M3).
- First version of **Practice today** (reviews + new material).
- Drills: note naming in all four clefs (timed, for reading fluency), **writing notes on the staff**,
  key signatures (identify and **write**), scales (**write** on staff / play / hear),
  intervals (identify / **write on staff** / play / hear).
- **Sight-reading drill:** a short notated pattern appears and the user plays it on the KeyStep;
  difficulty grows from single notes to short melodies to chords.
- Two-step spelling input (§5.3).
- **Accept:** user can complete an interval session in all three modes with KeyStep, and sees it scheduled for review.

### M3 — Chords & functional ear training (Ch. 6, 7, 8)
- Triad & seventh-chord drills; Roman numeral drills; cadence identification.
- Functional ear training (scale degrees and chords in key context).
- Circle of fifths & diatonic chord ladder widgets.
- **Weak Spots** page + automatically generated targeted drills; add weak spots to Practice today.
- **MIDI export:** any example, answer or sandbox state (chords held, scales, cadences) can be saved
  as a .mid file or dragged out of the app; MIDI output setting (§5) implemented.

### M4 — Lessons layer & course map (Ch. 1–8)
- MDX lesson pipeline; lesson page template (explanation → widget → "try it" mini-drill → link to book section).
- Course map showing chapters, lessons, drill mastery.
- Author lessons for chapters 1–3, 5–8.
- **Placement test** (§6) covering chapters 1–8; extend it as later chapters land.
- Custom practice sets: create/edit/save/import/export drill sets from the UI.
- **Backup and restore of progress:** export everything in IndexedDB (settings, SRS items, sessions, attempts,
  mistakes) as one versioned JSON file, and import it with *Replace* or *Merge* (newer SRS card wins; histories
  joined without duplicates), validated before anything is written. A "Last backup: …" reminder. Storage is
  per origin, so this is also how progress moves between the dev server, preview and a release build.
  (M3b asks the browser for persistent storage with `navigator.storage.persist()` and shows the result in
  Settings.)
- **Clear progress** (M4b, noted by the user during M4a): a Settings action that deletes progress (SRS items,
  sessions, attempts, mistakes, lesson state), with an option to keep settings, behind a clear confirmation
  that offers to download a backup first. Possibly per drill or chapter too ("reset this drill").

### M5 — Rhythm (Ch. 4)
- Rhythm engine & notation; metronome; latency calibration; tap-back drills; meter ID; notation-error drills.
- Extend StaffEntry with durations, dots, ties, rests, tuplets, and automatic beaming and bar-filling
  checks by meter; rhythm-writing and rhythmic-dictation drills; rhythm sight-reading (tap what you see).

### M6 — Harmony (Ch. 9, 16–23)
- Progression builder & player (with MIDI export of the progression, voicing and rhythm, for use in a DAW), harmonic flowchart, figured bass, secondary chords, mixture,
  N6, augmented sixths, modulation/pivot finder; drills + lessons.
- Carried over from M5 (DECISIONS "M5b decisions"): melodic dictation with rhythm (§7.6), written with
  StaffEntry's pitched rhythm mode, which M5b built but no drill uses yet. *Done in M6b.*
- M6b (from the review of M6a): name vii°7 in major (B–D–F–A♭ in C) as a chord borrowed from minor.
  `mixtureReading` only checks natural minor, so it misses borrowed chords that use minor's raised 7̂. *Done in
  M6b.*
- M6c (from the re-review of M6b): `displayedAccidentals` (`engine/notation.ts`) judges each chord on its own, so
  a note that returns to the key signature after an altered note on the same line or space gets no ♮ (lesson
  21.7: G♯2 then G2, F♯2 then F2 in the bass). Show a ♮ (a courtesy accidental is fine) when the previous chord
  altered that line or space, at least in lesson examples and widgets. Test it with the 21.7 example. *Done in
  M6c (on every staff: `displayedAccidentals` takes the column before).*
- M6c built: chapters 22–23 (10 lessons), the pivot-chord finder, key changes and pivots in the progression
  builder, and the modulation drills (DECISIONS "M6c decisions"). *Done.*

### M7 — Voice-leading checker (Ch. 26–30)
- Extend StaffEntry to 4-part SATB on a grand staff (mouse + "play a chord on KeyStep → assign voices by register").
- Rule engine: parallel/direct 5ths & 8ves, voice crossing/overlap, spacing, ranges, doubling,
  leading-tone and 7th resolution, six-four usage; configurable rule sets per chapter.
- Species counterpoint mode with cantus firmus library.
- Each violation is highlighted on the staff with an explanation.
- From the review of M6a: `voiceProgression` doubles the leading tone in V⁶ and V⁶/x (the six-four drill's
  V – V⁶ – V⁶₄, the progression builder's V⁶/V). The checker should flag a doubled leading tone, and the
  voicing should avoid it (M6a's tendency-tone option does this only for the secondary chord itself).
- From the re-review of M6b: root-position vii° doubles the leading tone too (I – vii° – I, heard in
  `mixture.borrowed` level 2). Fix it together with the V⁶ doubling above: never double the leading tone, in
  vii° (double its 3rd, 2̂) as in V⁶.
- From the review of M6c: `voiceAnalysed` lets the 7th of a diatonic V7 and vii°7 rise: it gives tendency
  tones only to applied, augmented-sixth and Neapolitan chords, so about two thirds of the seventh chords in
  `modulation.pivot` levels 1–3 resolve their 7th upward. The checker should flag an unresolved 7th, and the
  voicing should resolve it (give diatonic dominant sevenths `dominantTendency`, as the lesson examples of
  ch. 22–23 now do by hand).
- M7a built so far: the checker (`engine/voiceLeading.ts`) and the voicing fixes above: `voiceProgression`
  never doubles the leading tone in V⁶ or vii° (no first-inversion triad doubles its bass, no diminished triad its
  root), every 7th falls, and `voiceAnalysed` resolves diatonic V7 and vii°7. *Done in M7a.*
- M7a built: four-part entry (`SatbEntry`, voices by register with an override), the live checker in the Sandbox
  and lessons, chapters 26–27 (14 lessons), and the four-part drills: realize (write, play), find the error, hear
  the error (DECISIONS "M7 decisions"). *Done.*
- M7b built: chapters 28–29 (7 lessons): non-chord tones in four parts ("pick and place": the entry offers the NCTs
  that fit a selected note; the checker reads the eighths), the chromatic tendency-tone rules, and the drills
  `voice-leading.ncts` (embellish, find the NCT error) and `voice-leading.chromatic` (DECISIONS "M7b decisions").
  *Done.*
- From the reviews of M7a–M7b (for M7c): a chord played by MIDI could overwrite a partly entered column (matched
  by note name only); "find the error" could drop both parallels choices when the passage also had a hidden-5th
  warning; pin E minor i – V/III – V⁶₅ – i⁶ as a voicing regression case; model answers in the chromatic drill
  showed a wide tenor–bass spacing; i before N⁶ in F minor doubled its 5th. *Done in M7c* (DECISIONS "M7c
  decisions").
- Chapter 30 ships in two parts (DECISIONS "M7c decisions"). M7c: species counterpoint (30.1–30.6), with a fixed
  rhythm per species and Fux's cantus firmi plus original ones. M7d: invention expositions and fugue analysis
  (30.7–30.8), lessons, an exposition-layout widget and a real/tonal answer drill. 0.8.0 after M7d.
- M7c built: chapter 30.1–30.6 (6 lessons): the species counterpoint checker and solver (`engine/counterpoint.ts`),
  a two-part staff with each part's rhythm, counterpoint entry, the Sandbox's Counterpoint tab, and four drills
  `counterpoint.first` … `counterpoint.fourth` (write, find the error). *Done.*
- M7d built: chapter 30.7–30.8 (2 lessons): invention expositions (`InventionExposition`: the I–I–V–V–I plan from a
  theme, the book's adjustments switchable) and fugue analysis (`FugueAnswer`, real and tonal answers by
  `engine/fugue.ts`), and the drill `fugue.answers` (read, hear, write). *Done: M7 complete (0.8.0).*

### M8 — Analysis & form (Ch. 10–15, 24–25)
- Annotated playback engine (timeline of labels synced to score/audio).
- NCT labelling, motive transformations, phrase/period diagrams, form timelines, texture/clave pattern player.
- M8 ships in four parts, one version (0.9.0) after M8d (DECISIONS "M8 decisions"). M8a: ch. 10–11 (NCTs in a
  melody, motives). M8b: ch. 13 and 12 (phrases, periods, pop forms) and the annotated playback engine. M8c:
  ch. 14–15 (textures, the clave and pattern player, contrast). M8d: ch. 24–25 (binary, ternary, sonata, rondo).
  Form examples are originals, or timelines of named public-domain works; pop songs are named, never transcribed.
  Placement: one question per lesson in ch. 10, 11, 13, one per chapter elsewhere (budget about 165).
- M8a built: chapters 10–11 (16 lessons): non-chord tones in a melody (`engine/nct.ts`, `MelodyExample` with
  labels above the melody and numerals under the bass) and motives (`engine/motive.ts`, `MotiveTransformer`), and
  the drills `nct.melody` (read, hear, write) and `motive.alterations` (read, hear, write). *Done.*
- M8b built: chapters 12–13 (12 lessons): the annotated playback engine (`engine/timeline.ts`, `usePlayback`,
  `FormTimeline`: rows of labelled spans and a chord chart following the audio clock), phrases and periods
  (`engine/phrase.ts`, `PhraseDiagram`), pop forms (`engine/popForm.ts`, `PopSketch` with chords, bass and melody),
  and the drills `phrase.forms` and `form.pop` (read, hear). Placement: one question per lesson in ch. 13, one in
  all for ch. 12 (156 questions). *Done.*
- M8c built: chapters 14–15 (10 lessons): accompaniment patterns (`engine/texture.ts`, `exercises/textures.ts`) on
  a staff and a step grid (`StepGrid`), the pattern player (`PatternPlayer`: patterns, progressions, tempo, mutes)
  with Tone.js synth drums, contrast between sections (`exercises/contrast.ts`, `ContrastExample`), and the drills
  `texture.accompaniment` (read, hear) and `contrast.sections` (hear). Stems on part staves go by where the notes
  sit. Placement: one question in all for ch. 14 and for ch. 15 (158 questions). *Done.*
- M8d built: chapters 24–25 (12 lessons): binary, ternary, sonata and rondo forms (`engine/form.ts`), original
  pieces in each form built from the phrase library in any key (`exercises/forms.ts`, `FormPiece` with a timeline
  and the score), named public-domain works as timelines of bars and keys linked to IMSLP (`WorkTimeline`), and
  the drills `form.binary` and `form.large` (read, hear). Placement: one question in all for ch. 24 and for ch. 25
  (160 questions). *Done: M8 complete (0.9.0).*

### M9 — Jazz & post-tonal (Ch. 31–35)
- Jazz chord symbols, voicings, chord-scale table; set-theory calculator; 12-tone matrix; minimalism players.
- M9 ships in four parts, one version (0.10.0) after M9d (DECISIONS "M9 decisions"). M9a: ch. 31.1–31.7 (chord
  symbols, voicings). M9b: 31.8–31.11 and ch. 32. M9c: ch. 33 (set theory). M9d: ch. 34–35.
- M9a built: chapter 31.1–31.7 (7 lessons): jazz chord symbols (`engine/jazz.ts`: a parser, spelling, naming held
  notes; `JazzChords`, `JazzChordExplorer`), guide tones and five-note voicings (`engine/jazzVoicing.ts`,
  `JazzVoicings`), a "Jazz chords" switch in the Live Namer, and the drills `jazz.chords` and `jazz.voicings`
  (read, write, hear, play). Placement: one question in all for ch. 31 (161 questions). *Done.*
- M9b built: chapter 31.8–31.11 (4 lessons) and chapter 32 (4 lessons): jazz progressions with tritone substitutes
  and a jazz blues (`exercises/jazzProgressions.ts`), chord-scales worked out from the chord (`engine/chordScale.ts`,
  `ChordScaleExplorer`, `JazzScales`, `BebopBlocks`), planing, stacked chords and polychords (`engine/sonority.ts`,
  `Planing`, `StackBuilder`, `PolychordBuilder`), and the drills `jazz.progressions`, `jazz.scales` and
  `impressionism.sonorities`. Placement: one question in all for ch. 32 (162 questions). *Done.*
- M9c built: chapter 33 (7 lessons): set theory (`engine/setTheory.ts`: normal and prime form, interval vectors, the
  208 set classes, Tn/TnI), a calculator with a pitch-class clock (`SetCalculator`, in lessons and a Sandbox tab), a
  table of set classes, the `numbers` answer kind, and the drills `sets.forms`, `sets.classes` and `sets.operations`.
  Placement: one question in all for ch. 33 (163 questions). *Done.*
- M9d built: chapter 34 (6 lessons) and chapter 35 (2 lessons): tone rows (`engine/toneRow.ts`) with a tool for the 48
  forms and the matrix (`ToneRowTool`, in lessons and a Sandbox tab), minimalist processes (`engine/process.ts`) with
  players for additive process and phase shifting, and the drills `rows.forms`, `rows.write` and
  `minimalism.processes`. Placement: one question in all for each chapter (165 questions). *Done: M9 complete (0.10.0).*

### M10 — Harmonic dictation
- A drill for §7.8, the last ear-training item without one: hear a short progression in a key, then write its bass line
  and Roman numerals. It reuses the progression generator, four-part voicing, staff entry and numeral answers.
- Decided (DECISIONS "M10 decisions"): bass and numerals on one screen, right only when everything is; four levels (I, IV,
  V; ii and vi; first inversions and V⁷; minor keys); in chapter 9 with a short extra lesson. Version 0.11.0.
  *Done: M10 complete (0.11.0): drill `harmony.dictation`, lesson `harmonic-dictation`.*

---

## 10. Quality bar & conventions
- Engine: pure functions, ≥90% test coverage. **Write tests first**, derived from the book's practice
  exercises and Appendix A answers wherever possible (see M1); add fixtures for each new chapter before
  implementing it.
- **Docs live in `docs/`**; only README, CHANGELOG, LICENSE, AGENTS.md and `.github/` stay in the root.
  Create `AGENTS.md` and `.github/copilot-instructions.md` in M0 with a few lines: read `docs/PLAN.md`
  and `docs/ARCHITECTURE.md` before starting work; follow §10; log decisions in `docs/DECISIONS.md`.
- **Architecture doc:** `docs/ARCHITECTURE.md` describes the system *as built*. Update it in the same
  change as any code that alters modules, dependencies between layers, interfaces, data storage or
  events. At the end of every milestone, check it against the code and update its status table.
  Where it says "planned" and the code differs, the code wins: fix the doc and log why in DECISIONS.md.
- **Decision log:** record every non-trivial decision in `docs/DECISIONS.md` (date, decision, alternatives
  considered, reason). Anything that deviates from this plan must be logged there *and* flagged to the
  user at the end of the milestone.
- No theory logic in components.
- Accessibility: keyboard-navigable UI, color not the only signal of right/wrong.
- Every drill must give a *specific* explanation on a wrong answer.
- Keep a `CHANGELOG.md`; update README "What to try" per milestone.
- Ask the user before adding major dependencies beyond §2 (see §10b decision points).

---

## 10a. Git & GitHub workflow

The user creates the GitHub repo (`undertone`); the agent works in a local clone. Use `undertone` as the npm package name (`"private": true` in package.json, since it isn't published) and **Undertone** as the app's display name.

**Branches & pull requests**
- `main` is always runnable. **Never commit directly to `main`.**
- One branch per milestone (`m0-scaffold`, `m1-engine`, …); smaller feature branches off it are fine.
- At the end of a milestone, open a PR into `main` using the PR template: summary, "How to test this
  milestone" checklist, plan deviations (from DECISIONS.md), screenshots. **The user merges after trying it.**
- Suggest to the user: protect `main` (require PR + passing CI).

**Commits**
- Small, focused commits using Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`),
  with a scope where useful (`feat(engine): spell secondary dominants`).
- Each commit should build and pass tests. Doc updates (ARCHITECTURE/DECISIONS) go in the same commit as
  the code they describe.

**One set of checks, run in both places.** Local hooks and CI must run the *same* npm scripts, so a
commit that passes locally passes in CI. Define these in `package.json`:

| Script | Runs |
|---|---|
| `lint` | `eslint . --max-warnings 0` |
| `format:check` | `prettier --check .` |
| `typecheck` | `tsc --noEmit` (all tsconfigs) |
| `test` | `vitest run --coverage` (fails below thresholds: engine ≥90%, overall ≥70%) |
| `test:e2e` | `playwright test` (Chromium; from M2) |
| `build` | `vite build` |
| `check` | `lint` + `format:check` + `typecheck` + `test` + `build`: **the full gate** |

**Local checks (before code reaches GitHub)** — set up in M0 with **husky** + **lint-staged** + **commitlint**:
- `pre-commit`: lint-staged (ESLint `--fix` + Prettier on staged files) then `npm run typecheck` and
  `vitest related --run` on staged files: fast, a few seconds.
- `commit-msg`: commitlint enforces Conventional Commits.
- `pre-push`: `npm run check` (plus `test:e2e` once it exists): the full gate.
- `npm install` sets up the hooks automatically (`prepare` script), so contributors get them too.
- **Agent rule:** run `npm run check` before every commit it makes, and never bypass hooks
  (`--no-verify`). If a check fails, fix the cause; don't loosen lint rules, skip tests or lower
  coverage thresholds without asking the user and logging it in DECISIONS.md.

**CI (GitHub Actions)** — `.github/workflows/ci.yml`
- Triggers: every push to any branch, every PR to `main`, and manual (`workflow_dispatch`).
- `concurrency` group per branch with `cancel-in-progress: true`; `permissions: contents: read`.
- Node version from `.nvmrc` via `actions/setup-node` with npm caching; install with `npm ci`.
- Jobs (run in parallel, all required):
  1. **quality** — `lint`, `format:check`, `typecheck`
  2. **unit** — `test`; upload the coverage report as an artifact
  3. **build** — `build`; upload `dist/` as an artifact (so any PR's build can be downloaded and tried)
  4. **e2e** (from M2) — install Playwright Chromium (cache it), run `test:e2e` against `vite preview`;
     upload the Playwright report on failure. Web MIDI is mocked in e2e tests (inject a fake
     `navigator.requestMIDIAccess`), so MIDI paths are tested without hardware.
- Branch protection (user sets this up): require PRs into `main`, with **quality, unit, build, e2e** as required checks.
- Keep the README showing a CI status badge.

**CD: releases** — `.github/workflows/release.yml`, triggered by pushing a `v*` tag:
1. Run the full `check` (and e2e) again. Never release a build that skipped checks.
2. Build, then zip `dist/` with a short `HOW-TO-RUN.txt` (`npx serve .`, then open it in Chrome/Edge;
   MIDI needs Chrome/Edge) and the license/attribution files.
3. Create a GitHub Release for the tag with notes from the matching CHANGELOG section, and attach the zip.
   Use the `gh` CLI with the built-in `GITHUB_TOKEN` (`permissions: contents: write` on this job only).
- Versioning: tag each merged milestone (`v0.1.0` = M0, `v0.2.0` = M1, …; semver, pre-1.0 during v1).
  The agent prepares the CHANGELOG entry and the version bump in the milestone PR. **The user pushes the tag**
  (or asks the agent to), so nothing is released without their say-so.
- Hosting (pulled forward from the roadmap, see DECISIONS "Static hosting on Vercel"): Vercel's GitHub
  integration deploys `main` to production and every PR to a preview URL. Config: `vercel.json`.

**Repo hygiene**
- `.gitignore`: `node_modules/`, `dist/`, coverage, Playwright reports, `.env*`, OS/editor files.
- `.gitattributes`: normalise line endings (`* text=auto`); mark audio files as binary.
- **Audio samples:** commit only a reduced piano sample set (e.g. every minor third, compressed .ogg/.mp3,
  under ~10 MB total) with its license/attribution file. No Git LFS unless the user agrees.
- Dependabot for npm and GitHub Actions (weekly, grouped minor/patch updates).
- `.github/pull_request_template.md`, and issue templates for bug report and theory error
  ("the app labelled X but it should be Y"), since theory mistakes are the most important bugs.
- LICENSE: MIT for code, CC BY-SA 4.0 for lesson content (§8); separate attribution for samples.
- Never commit secrets (none are expected — the app has no server).

## 10b. Keeping the user in the loop: understanding and decisions

The user wants to understand how every part is built, so they can make good technical decisions.
Treat explaining as part of the work, not an extra.

**Audience level:** the user is comfortable with React and TypeScript and has built projects with both
professionally. Don't explain React/TS basics. Focus explanations on what's specific to this project:
the music-theory logic, Web MIDI and Web Audio (Tone.js), VexFlow, Zustand patterns, FSRS/spaced
repetition, IndexedDB, Vitest/Playwright setup, the CI/CD pipeline, and the architectural reasoning.

**Decision points: ask, don't assume.** Before any of the following, stop and present the choice to
the user: 2–3 options, each with trade-offs in plain terms, plus your recommendation and why. Wait for
their answer, then log it in `docs/DECISIONS.md`.
- adding, swapping or removing a dependency;
- changing the architecture: layers, module boundaries, the event model, store layout;
- the storage schema or anything needing a data migration;
- anything that's hard to undo later, or that departs from this plan;
- when the plan is ambiguous or silent and the choice affects more than one file.
Small, local, easily reversed choices (naming, internal helpers) don't need asking. Log them only if they're notable.

**Guides (`docs/guides/`).** One short explainer per area, written for the user, updated whenever that
area changes. Start each in the milestone that builds it:
`engine.md` (how notes, spelling and chord ID work), `midi-and-input.md`, `audio.md`, `notation.md`
(VexFlow and StaffEntry), `state.md` (Zustand stores and data flow), `exercises.md` (generators, drill
JSON, checking, SRS), `storage.md`, `testing.md`, `ci-cd.md`, `styling.md`.
Each guide covers:
1. **What it does** and where it sits (link to the ARCHITECTURE.md section).
2. **How it works**: the key idea, then a walk through the main code path with file links.
3. **Why it's built this way**: alternatives considered (link DECISIONS.md entries).
4. **The tools it uses**: what each library is for, with a short primer on any concept the user may be
   new to (e.g. what a Zustand selector is, how Web MIDI messages are structured, what a Vitest mock does).
5. **How to change it safely**: where to make common changes, which tests cover it, known pitfalls.
6. **Try it yourself**: one or two small exercises (e.g. "add a new chord type to the namer").

**Milestone walkthrough.** Each milestone PR includes a "How it works" section: a 5-minute tour of
what was built, the order to read the files in, the main data flow for one real action
(e.g. "you press a key → … → the staff updates"), and any concepts that were new in this milestone.

**Code.** Each module starts with a short header comment on its purpose and how it fits in. Comment the *why*
on non-obvious logic (especially spelling and theory rules, citing the book section). No noise comments.

**Questions.** When the user asks how something works, answer by explaining in chat *and* improving
the relevant guide if it didn't already make it clear.

## 11. Roadmap (post-v1)
- Optional account sync (static hosting is done: Vercel, see §10a).
- Packaged desktop app (Electron — Chromium supports Web MIDI; note Tauri's macOS/Linux webviews do not).
- Visual design polish, theming, mobile layout. First: on phones the header's navigation is about 760 px wide and makes
  the whole page scroll sideways.
- Analyze MIDI from KeyStep's sequencer/arpeggiator or from imported MIDI files.
- **Solfège options:** display scale degrees as numbers (1̂, 2̂…), movable-do syllables (do, re, mi; la-based
  or do-based minor), fixed-do, or combinations — in lessons, ear-training answers and feedback.
- More sounds (synth pads, EP) and user-selectable instruments.
- Teacher/class features: shareable drill presets.
- Phrases in 3/4: the phrase library (`content/phrases.ts`) is in 4/4 only, so the minuet-and-trio example is too.
