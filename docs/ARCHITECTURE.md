# Undertone — Architecture

How the app is put together. This describes the system **as built**; sections not yet implemented are
marked *planned*. The coding agent keeps this file current (see `docs/PLAN.md` §10).
For *what* to build and *when*, see `docs/PLAN.md`. For *why* things changed, see `docs/DECISIONS.md`.
For a guided, plain-language walkthrough of each area, see `docs/guides/` (one per area; linked below as they're written).

_Last checked against code: 2026-12-14 (M5b)_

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
    Engine[pitch · spelling · interval · scale · key · chord · roman · rhythm · voiceLeading · embellishment · postTonal]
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
  UI --> SRS
  UI --> Store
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
| Exercises | `src/exercises/` | engine, zod | React, io, state (questions are plain data; the UI draws them) |
| SRS & state | `src/srs/`, `src/state/` | engine types | UI |
| UI | `src/ui/`, `src/pages/` | everything above | — (but no theory logic in components) |
| App (composition root) | `src/app/` | everything | — (creates services, wires them to stores, defines routes) |
| Content | `src/content/` | types only (e.g. `Mode`); MDX lessons import nothing: the lesson page passes them their widgets | runtime code from other layers |

State and SRS may import **types** from `io/` (e.g. `CaptureMode`) and `exercises/framework` (e.g. `Mode`,
`SessionSummary`): type-only imports, no runtime dependency (`progressStore` also calls the pure `summarize`). The engine rule is enforced by ESLint (`no-restricted-imports` on `src/engine/**`).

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
| `key.ts` | `KeyContext`; signatures by line-of-fifths arithmetic; relative/parallel keys; a key's note collection (minor includes raised 6̂/7̂); key from a degree name; Krumhansl–Kessler key finding; key labels as analyses write them, "G:" or "f♯:" (M6c). |
| `chord.ts` | Chord templates, lead-sheet symbols (parse + print), close voicing, and `identifyChord`: every reading of a note set, spelled from the key and ranked. The augmented sixths are qualities read only in a key, from written notes spelled that way (M6b). |
| `roman.ts` | Roman numerals with figured-bass inversions: diatonic (M1), secondary chords, V7/V or vii°7/ii, and chords a major key borrows from minor, ♭VII or iv (M6a); the Neapolitan (N6) and augmented sixths (It+6, Fr+6, Ger+6, EnGer+6), vii°7 borrowed in major (M6b); `diatonicChord` builds the triad or seventh on a degree (M3), `secondaryChord` a secondary chord (M6a), `augmentedSixthChord` an augmented sixth (M6b); `parseRoman` reads a numeral ("V6/5/ii", "N6", "Ger+6") in a key; an augmented triad on 5̂ is V+ (M6c). |
| `progression.ts` | Harmonic function (book §9.4: tonic, tonic prolongation, pre-dominant, dominant), the flowchart of usual next chords and why a step goes against it, the circle-of-fifths progression, and reading a progression of numerals with lengths (M6a); the Neapolitan and augmented sixths as chromatic pre-dominants, the Picardy third at the end of a minor progression, and `voiceAnalysed`, which voices a progression with its chromatic chords' tendency tones (M6b); key changes and pivot chords in a progression ("C: I G: vi=ii V7 I") and `formatProgression`, which writes one back (M6c). |
| `modulation.ts` | Modulation (M6c, book ch. 22–23): closely related keys, how a new key relates to the old, chromatic mediants, and `pivotChords`, every chord named in both keys (diatonic, chromatic, enharmonic: V7 ↔ Ger+6, vii°7 and V+ respelled), with a short modulation through each. |
| `figuredBass.ts` | Figured bass (book ch. 16, M6a): a bass note and figures → the notes above it in a key, with accidentals. |
| `voicing.ts` | Four-voice block chords for heard and shown progressions: low bass, upper voices in their ranges, smooth motion, a chosen top note at the end (M3); with tendency tones, leading tones and 7ths that resolve, and a secondary chord's resolution (M6a). Since M7 every progression is searched over all arrangements: every 7th falls, no first-inversion triad doubles its bass, no diminished triad its root, no voice moves by an augmented interval. |
| `embellishment.ts` | Non-chord tones in four parts (M7b, book ch. 28): an `Embellishment` (a pitch on or after the beat) per voice, `classifyNct` (passing, neighbour, suspension… from the notes around it), `nctOptions` (what fits one note, with its pitch: the "pick and place" menu) and `choraleSound` (the lines as timed notes). |
| `voiceLeading.ts` | The voice-leading checker (M7, book ch. 26–29; non-chord tones and chromatic tendency tones since M7b): `checkVoiceLeading(chords, key, rules)` lists every broken part-writing rule in a four-part progression (range, spacing, crossing, overlap, parallel and hidden 5ths and octaves, melody, chord members, doubling, the leading tone and 7th, six-four chords), each an error or a warning, with the chord, the voices and an explanation. `leadingToneOf`, `sixFourKind`. |
| `counterpoint.ts` | Species counterpoint (M7c, book ch. 30.1–30.5): modes (a final and a name; the parent major's signature; the raised leading tone), each species' fixed rhythm (`cpRhythm`: slots to write, ties and the fourth species' rest), `checkCounterpoint(exercise, line)` (every broken rule of §30.2–30.5 on a complete or partial line, each an error or a warning, with the slots to mark), `solveCounterpoint` (a correct line by depth-first search with random restarts), `counterpointSound`, and the two parts as staff lines (`cpStaffLines`, `cpClefs`). |
| `melody.ts` | A melody with rhythm (M7d; its own module since M8a): `MelodyNote`, `parseMelody`/`formatMelody` (`C4/q D4/8. r/16 E4/h~`), `melodyTicks`, `isStep`, `shiftSteps` (along a scale), `moveToKey` (the same melody in another key, its tonic in the nearest octave), and a melody as a staff line with labels above and below its notes (`melodyStaffLine`, `melodyClef`) and as timed notes (`melodySound`). |
| `nct.ts` | Non-chord tones in a melody (M8a, book ch. 10): harmony as text (`parseHarmony`: `I/h V7/q.`), `readMelody` (each note a chord tone of the chord sounding at its onset, or an NCT named by how it's reached and left and its accent: passing, neighbour, appoggiatura, escape, double neighbour, anticipation, pedal, suspension with its figure, retardation, incomplete neighbour), `describeReading` (why), `metricWeight`, `beatName`, the chords as a bass and as block chords above it (`harmonyBass`, `harmonySound`), part-writing faults between melody and bass (`outerVoiceFaults`), `prettyNumeral` (`V7` → `V⁷`). |
| `timeline.ts` | The annotated playback engine's model (M8b): a piece as rows of labelled spans in beats (sections, phrases, cadences, chords), `beatAt` (elapsed seconds → the beat sounding), `spanAt`, `barOf`/`barsText`, `sequence` (spans end to end), `sliceTimeline`. Times in beats, so a timeline doesn't depend on tempo. |
| `phrase.ts` | Phrases in combination (M8b, book ch. 13): `cadenceAt` (PAC, IAC, HC, PC, DC from the last two chords and the melody's last note) and `explainCadence`, `conclusiveness`, `phraseLetters` (a, a′, b by opening and cadence), `classifyPhrases` (the book's §13.8 table: parallel or contrasting period, repeated phrase, phrase group or chain, asymmetrical, double or repeated period) and `explainForm`. |
| `popForm.ts` | Form in popular music (M8b, book ch. 12): sections as bars of Roman numerals, `isTwelveBarBlues` (with the quick change and a turnaround), `isClosed` and `explainOpenClosed`, `chordLetters`, `classifyPopForm` (simple or contrasting verse–chorus, AABA, ABAC, 12-bar blues) and `explainPopForm`. |
| `form.ts` | Binary, ternary, sonata and rondo forms (M8d, book ch. 24–25), from what each phrase does (opening, ending, cadence, the key it cadences in): `classifySmallForm` (ternary, then rounded, balanced, simple binary), `continuity` (sectional or continuous), `followsBinaryPrinciple`, `isTwoReprise`, `smallFormName` ("two-reprise continuous rounded binary"); `classifyLargeForm` by letter scheme and keys (five- and seven-part rondo, sonata rondo, sonata, sonatina); an explanation for each. |
| `texture.ts` | Accompaniment patterns (M8c, book ch. 14): each pattern as data in sixteenth steps over one or two bars (`ACCOMPANIMENTS`: chorale, arpeggios, Alberti bass, block-chord rhythms, afterbeats and offbeats, 3+3+2, the son clave, the reggaeton beat, longer groupings), a part's role (chords, bass, broken chord, or a drum with its General MIDI note), onsets, written and sounding length; `partLengths`, `stepValues` (a length as tied notes the usual notation allows), `StepGrid`. |
| `motive.ts` | Melodic alteration (M8a, book ch. 11.2): transposition along the scale, inversion (tonal or real, about the first note), retrograde (rhythm too), augmentation, diminution, and the inexact ones (a changed interval or rhythm, ornamentation, extension); `exactReadings` (every exact alteration that turns one melody into another). |
| `fugue.ts` | Invention expositions and fugal answers (M7d, book ch. 30.7–30.8): `fugueAnswer` (real, or tonal: 5̂ in the subject's head answered by 1̂, the rest a 5th up, with the changed notes), `realAnswer`, `inventionExposition` (the four-bar I–I–V–V–I plan from a one-bar theme, with the book's adjustments, each switchable and listed). Melodies come from `melody.ts`. |
| `spelling.ts` | MIDI → spelled pitches from context (PLAN §5 strategy 2): chord structure first, else the key's diatonic note, else the conventional chromatic spelling. |
| `notation.ts` | Clefs (treble, bass, alto, tenor), staff positions ↔ pitches (using the key signature), ledger lines, which accidentals to print, the grand-staff split; `stemDirection` (M8c: by the note farthest from the middle line). |
| `jazz.ts` | Jazz chords (M9a, book ch. 31.1–31.6), next to `chord.ts`: a chord is its members counted from the major scale of the root (`JazzMember`: number, alter). `parseJazzSymbol` (book-style symbols and common aliases), `makeJazzChord` (members, notes by the rule as `tones`, as usually written as `shown`), `acceptsSpelling`, `JAZZ_FAMILIES` (the book's §31.4 list), `identifyJazz` (held notes → readings, the 5th or root possibly left out), `describeMembers`, `stackJazzChord`. |
| `jazzVoicing.ts` | Voicing jazz chords (M9a, book ch. 31.7): `guideTones`, `jazzVoicings` (guide tones alone, spread, close), `voiceJazz` (a progression's voicings whose upper notes move least). |
| `chordScale.ts` | Chord-scales (M9b, book ch. 31.9–31.11): `chordGaps`, `fittingScales` (every scale the book's method allows), `usualScales` (the book's table), `scaleOverChord` (spelled around the chord, each note's member), `SCALE_INFO` (names), `sameNotes`, `harmonizeBebop` (block chords). |
| `sonority.ts` | Ch. 32 (M9b): stacks of 3rds, 4ths, 5ths or 2nds (`buildStack`, `restack`, `readStack`), `makePolychord`, planing (`planeExactly`, `planeInKey`, `readPlaning`), `isPandiatonic`. |
| `setTheory.ts` | Pitch-class sets (M9c, book ch. 33): `normalForm`, `primeForm` (and `find…` versions with the working), `intervalVector`, `SET_CLASSES` with Forte numbers, `zPartner`, `complement`, `operateOnSet` and `operationsBetween` (Tₙ, TₙI), `parseSet`, `spellPcs`, `risingPitches`. |
| `toneRow.ts` | Tone rows (M9d, book ch. 34): `readRow`, `rowForm` (P, I, R, RI; R and RI numbered by their last note, 0 always C), `formsMatching`, `rowSteps`, `rowMatrix`, `rowSegments`, `findRowProperties` (derived rows, mirrors, combinatorial partners). All but the matrix and the properties work for a series of any length. |
| `process.ts` | Minimalist processes (M9d, book ch. 35): `processStages` (adding, taking away, lengthening, rotating), `rotate`, `phaseSections` (hold, slide, hold … back to unison), `secondPlayerAt`, `phaseNotes` (timed notes for both players). |
| `namer.ts` | The Live Namer's analysis: one note (scale degree), an interval, or a chord with inversion, Roman numeral and other readings; with `{ jazz: true }` (M9a) also jazz chords, when there's no ordinary reading, and 6th chords for the first inversion of m7 and ø7 (`ordinary` holds the inversion); a 7(♭5) goes by its root in the bass, and a °7 also lists the one on its bass (`byBass`). |
| `rhythmPlayback.ts` | A rhythm at a tempo → timed notes and metronome clicks, with a count-in bar (M5), plus an optional pickup, accents and swing. Lesson examples and rhythm questions use it. |
| `rhythm.ts` | Rhythm and meter (M5): durations in integer ticks (dots, ties, rests, triplets, duplets), time signatures and meters (simple/compound × duple/triple/quadruple), a text format (`q. 8 3[8 8 8]`), the C and cut-time signs, uneven bars with their groups (`5/8:3+2`), pickups, bars, beaming by the beat, notation checks (book §4.6; unfinished tuplets from M5b), timing. |
| `tapTiming.ts` | Tapped rhythms (M5b): `gradeTaps` matches taps to onsets within ⅛ of a beat (at least 35 ms), in order: the matching with the most hits, then the least total error, since neighbouring windows can overlap; `estimateLatency` is the median offset of taps from clicks, for calibration. |
| `keyTracker.ts` | Auto-detects the key from recent notes: fading pitch-class weights + `estimateKey`, with a margin so it doesn't flicker. |

Tests sit next to each module; `book.test.ts` runs the book fixtures in `tests/fixtures/book/`.

### IO (`src/io/`)
- **MidiService** (`io/midi/MidiService.ts`) — Web MIDI access and status, device list/selection (a missing
  remembered device falls back to all inputs), hot-plug (stuck notes released on unplug), message decoding
  (`midiMessage.ts`: note on/off, velocity-0 = off, CC64 sustain, all-notes-off, any channel). Accepts the
  same `press`/`release` calls from the on-screen piano and the computer keyboard. Tracks held vs. sounding
  notes (`noteTracker.ts`), runs chord capture (`chordCapture.ts`: on release / on hold) and sequence
  capture (`sequenceCapture.ts`), and owns **latch mode** (toggle keys, then Submit). A note held by two
  sources is released only when both let go. **MIDI output** (M3b): lists outputs, `selectOutput`, `sendNote` /
  `sendSustain` on a channel, and `stopOutput` ends the notes it started (on a change of output, channel or echo,
  and on dispose). Loopback ports (IAC Driver): listening to all inputs skips the chosen output's own input (same
  name and manufacturer), and incoming messages that exactly repeat one sent within 50 ms are dropped (see the
  [MIDI guide](guides/midi-and-input.md)). Latency calibration (M5b) isn't in MidiService: taps are timed in the UI
  (`ui/components/Tap/useTapRun.ts`) from event timestamps, and the engine's `estimateLatency` measures the offset.
- **MIDI files** (M3b) — `midiFile.ts` writes Standard MIDI Files (format 0: track name, tempo, 4/4, notes;
  our own writer instead of `@tonejs/midi`, see DECISIONS.md "M3b decisions") and turns played steps into timed
  notes (`stepsToNotes`, the same timing as `AudioService.playSteps`). `takeRecorder.ts` records note events
  (with the sustain pedal) as a take for the Sandbox recorder. Both are pure.
- **Persistent storage** (M3b) — `io/storage/persistence.ts`: `storageInfo` (persisted? bytes used) and
  `requestPersistence` (`navigator.storage.persist()`; never rejects). `app/wiring.ts` asks once after the first
  saved session; Settings → Your progress shows the status and can ask again.
- **Computer keyboard** — `qwerty.ts` (pure mapping by `KeyboardEvent.code`) and `qwertyAdapter.ts`
  (window listeners → MidiService; Z/X octave, Enter/Escape for latch, release-all on window blur).
- **AudioService** (`io/audio/AudioService.ts`) — lazy-loads Tone.js; `PolySynth` while loading or if
  samples fail, then a `Sampler` with the bundled Salamander samples (`public/samples/piano/`, A0–C8 in
  minor thirds). `unlock()` must run in a user gesture; `installUnlockOnFirstGesture` does it on the first
  pointer/key press (and keeps listening until audio has started). `preload()` imports Tone.js after the first
  render and starts loading the samples, so `unlock()` can call `Tone.start()` synchronously inside the gesture
  and the first note is piano. Since M8c it also builds a drum kit from Tone.js synths (`drums.ts`: kick, snare,
  side stick, hi-hat, clave) and a synth lead, for timed notes whose `voice` is `drums` or `lead`. Notes that can't play yet (audio locked or samples loading) are queued and start
  once possible, if still held; the synth is used only if samples fail or take over 1 s after audio starts. Never rejects: status becomes `unavailable` and a later
  call retries. MIDI input isn't a user gesture: a MIDI note while audio is locked sets `inputStore.soundBlocked`
  and the dock shows a "click anywhere to turn on sound" prompt.
  **Playback route** (M3b): `playChord`/`playSteps` go to the built-in piano, a `NoteSink` (MIDI out) or both
  (`setPlaybackRoute`, set by `app/wiring.ts` from Settings; MIDI out falls back to built-in when unplugged). Live
  notes stay built-in; echoing your playing to MIDI out is wired separately in `wiring.ts`.
  **Timed playback** (M5): `playTimed(notes, clicks)` and `startClicks(clicks)` book notes and metronome clicks on
  the audio clock through `scheduler.ts` (a 25 ms timer books everything due in the next 120 ms at its exact audio
  time), so rhythms are steady and can be stopped. Clicks are a short square-wave `Tone.Synth`, always built in;
  MIDI out gets the notes on timers. `playTimed`'s `onStart` (M5b) reports when time 0 is heard on the
  `performance.now()` clock (from `getOutputTimestamp`, else `outputLatency`), so taps can be lined up with it.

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
Pure TypeScript (no React): questions are data, the UI draws them (DECISIONS.md, M2). Guide:
[guides/exercises.md](guides/exercises.md).

*Built (M2a):*
| Module | What it does |
|---|---|
| `framework/types.ts` | `Generator` (parse / generate / check), `Question` (prompt: text, staff, sounds; input kind: choice, staff, notes), `Answer`, `CheckResult` with `Feedback` and `Confusion`. Modes: read, write, hear, play. |
| `framework/rng.ts` | Seeded RNG (mulberry32), `pick`, `shuffle`. |
| `framework/drill.ts` | Drill JSON schema (zod), validation against the generator, tier param merging, course order. |
| `framework/session.ts` | A session as pure state: start, answer, next (with difficulty ramping), summary. |
| `generators/interval.ts` | Interval questions in all four modes, with spelled feedback and confusions. |
| `registry.ts`, `drills.ts` | Generators by id; the built-in drills from `src/content/drills/*.json`, validated at load. |

*Built (M2b):*
| Module | What it does |
|---|---|
| `generators/shared.ts` | Param parsing, spelling played notes like the expected ones, naming lines and spaces ("the 2nd space"). |
| `generators/note.ts` | Single notes in four clefs: name (letter keys), register (octave), write, play. Timed tiers. |
| `generators/keySignature.ts` | Major/minor key signatures: identify (read) and write (place the accidentals). |
| `generators/scale.ts` | Major and three minor forms: identify by sight or ear, write on the staff, play. |
| `generators/sightReading.ts` | Notated patterns (notes, melodies in a key, triads) to play, checked step by step. |

*Built (M3a):*
| Module | What it does |
|---|---|
| `generators/intervalSize.ts` | The size of an interval by counting letters (ch. 5.1): name it, or write a note at a given size with any accidental; up to a 13th. |
| `generators/intervalInversion.ts` | What an interval inverts to (ch. 5.4): choose it among the usual slips, or keep one note and write the other an octave away. |
| `generators/harmony.ts` | Random keys, the key-setting cadence, Roman numeral labels (V⁶₅), placing a chord on a staff, checking a written or played chord. |
| `generators/chord.ts` | Triads and sevenths: quality, inversion or lead-sheet symbol; read, hear, write, play. |
| `generators/chordAnalysis.ts` | A triad spread over the grand staff with a note doubled (ch. 6.4): its root, or its whole symbol. |
| `generators/roman.ts` | Diatonic chords in a key by Roman numeral; hear mode is functional ear training (cadence first). |
| `generators/scaleDegree.ts` | Scale-degree names on the staff; degrees by ear after a cadence; find a degree on the keyboard. |
| `generators/cadence.ts` | PAC, IAC, half, plagal and deceptive cadences, on a grand staff and by ear. |

Prompts and feedback can carry a `context` (the cadence that sets up the key), played before the sound.

*Built (M5a):*
| Module | What it does |
|---|---|
| `generators/rhythmShared.ts` | Random well-written bars from one-beat cells (three levels), rhythm notation on a one-line staff, the sound of a rhythm (count-in and clicks, or a low note on each downbeat). |
| `generators/meter.ts` | Name the meter of a time signature (read, hear), or pick the time signature for two bars drawn without it. |
| `generators/noteValue.ts` | Names of notes and rests, the rest that matches a note, how many short notes fill a longer one (ch. 4.2); beats a note lasts in a time signature; the single note equal to tied notes; the plain note a triplet or duplet lasts. |
| `generators/rhythmErrors.ts` | Is the bar written correctly? Too long, too short, a beam that hides the beat (in any convention), a note hiding a beat (book §4.6), decided by the engine's `notationIssues`. |
| `generators/rhythmHearing.ts` | A bar played after a count-in; pick it from three notated bars that differ by a beat. |

*Built (M5b):*
| Module | What it does |
|---|---|
| `generators/rhythmTap.ts` | Tap what you see (play) and tap it back (hear): a `taps` input (clicks, count-in, length), graded by the engine's `gradeTaps`; feedback carries `taps` for a timeline. |
| `generators/rhythmWrite.ts` | Write rhythms on a one-line staff (`rhythm` input): finish a bar, rewrite an unclear rhythm (hidden beat, across the bar line), and dictation (hear: onsets must match, lengths are mentioned). |
| `generators/melodicDictation.ts` | Melodic dictation (M6b): a cadence, then a melody generated by rules; write it (plain staff, or with its rhythm as a `melody` answer) or play it back. |

*Built (M10):*
| Module | What it does |
|---|---|
| `generators/enharmonic.ts` | Another name for a note: choose it, or write it (ch. 1.5). |
| `generators/step.ts` | Half and whole steps, before intervals have names (ch. 2.1). |
| `generators/keyRelation.ts` | Relative and parallel keys: name the other key, or write its signature (ch. 3.2). |
| `generators/marking.ts` | What a performance marking means, shown on four notes and played as marked (ch. 4's extra lesson). |
| `generators/harmonicDictation.ts` | Harmonic dictation: a cadence, then a progression generated from a table of usual successors; write its bass line and numerals (the `bassNumerals` answer). |

*Built (M6a):*
| Module | What it does |
|---|---|
| `generators/harmonicFunction.ts` | A chord's function in its key (tonic, tonic prolongation, pre-dominant, dominant; book §9.4), by sight or by ear. |
| `generators/progression.ts` | Complete the progression (one chord missing; exactly one offered chord fits the flowchart) and progressions by ear, from lists of numerals in the drill JSON. |
| `generators/figuredBass.ts` | Inversion figures for a chord (read), and realizing a bass note with figures and their accidentals on a grand staff (write). |
| `generators/sixFour.ts` | Cadential, passing, pedal or arpeggiated six-four, from a short progression on the staff or by ear. |
| `generators/secondary.ts` | Secondary dominants and leading-tone chords (V7/V, vii°7/ii): read, write, play, and by ear (which chord the resolution tonicizes). |
| `generators/chromatic.ts` | Chromatic chords by numeral (M6b): borrowed chords, the Neapolitan, augmented sixths, and telling them from secondary chords; read, write, play, and by ear in a short progression against the chords listed to compare. |
| `generators/modulation.ts` | Modulation (M6c): closely related keys (read, and write the signature of one); a voiced modulation through a pivot (diatonic, chromatic or enharmonic, by chord type) → the new key or the pivot's two numerals (read), or where it went after a cadence (hear). |
| `generators/embellish.ts` | Non-chord tones in four parts (M7b, ch. 28): add NCTs to a given, locked progression from the menu (write, graded by the checker), or name the rule a planted NCT breaks (read). |
| `cantusFirmi.ts` | The cantus firmi (M7c) read from `content/cantusFirmi.ts` into pitches and modes. |
| `fugueThemes.ts` | The fugue subjects and invention themes (M7d) read from `content/fugueThemes.ts` into keys and melodies; `subjectIn` moves a subject to another key of its mode. |
| `generators/counterpoint.ts` | Species counterpoint (M7c, ch. 30): write a counterpoint of the drill's species against a c.f. (a `counterpoint` answer, graded by the checker), or name the one rule a changed note breaks (read). C.f.s may move to another final (`maxKeyAccidentals`); model solutions are kept, four per exercise. |
| `motives.ts` | The motives (M8a) read from `content/motives.ts` into keys and melodies; `keyOf` turns "C major" into a key. |
| `generators/nct.ts` | Non-chord tones in a melody (M8a, ch. 10): name the marked note of a generated melody over chords (read; NCT or chord tone), name the one NCT by ear (hear: passing, neighbour, appoggiatura, anticipation, pedal, suspension), or write a given NCT into a gap (write: one note, graded by `readMelody`). |
| `phrases.ts` | Pieces of phrases (M8b): `buildPiece` (openings and endings from `content/phrases.ts` in a key, optionally elided), `pieceProblems` (part-writing faults within a phrase, a cadence that doesn't read as meant, range, leaps), `pieceSound`, `pieceLines` (a phrase a system, letters, cadences, numerals), `pieceTimeline`. Shared by the phrase drill and `PhraseDiagram`. |
| `popSketch.ts` | Pop-form sketches (M8b): `buildSketch` (sections from `content/popSections.ts` in a key, blues variants), `sketchSound` (comping pattern, root bass, melody; one section or all), `sketchTimeline` (sections, chords bar by bar), `sectionLine` (a lead-sheet staff), `SKETCHES` per form. Shared by the pop-form drill and `PopSketch`. |
| `textures.ts` | Accompaniments over a progression (M8c): `chordSpans`, `realize` (a pattern's parts as notes over the chords, voiced close or open, chorale tops, anticipations), `partsSound` (velocity, hold, register shift, voice), `partsLines` (a staff a part, numerals under the lowest), `patternGrid`, `chordTimeline`, `textureExample`. Shared by the texture drill and `PatternPlayer`. |
| `contrast.ts` | Contrast between sections (M8c): the elements and their values (`ELEMENTS`, `SectionSettings`), `contrastTune` (four bars of an M8b original), `minorBars`/`minorMelody`, `sectionSound` (melody, chords, bass by the settings), `contrastPlayback` (sections in a row, with a timeline), `changedElements`, `parseSettings`/`parseSections` (lesson text). Shared by the contrast drill and `ContrastExample`. |
| `forms.ts` | Pieces in binary, ternary, sonata and rondo forms (M8d), written as sections of phrases (`parseForm`: `A=Minuet:: step-down/hc-plain step-down/pac-passing@V \| B:: …`) and built from the M8b phrase library in a key (`buildForm`: each half phrase in its own key, minor keys by rule, octaves chosen so key changes don't leap, `halfShifts`); `formProblems` (part-writing, cadences, range, leaps); `formSound` (repeats played); `playedPiece` (repeats written out, for quizzes and leap checks); `formLines` (the score: repeat signs, section and phrase labels, cadences, numerals with each new key named); `formTimeline` (phrases or sections numbered, or sections named; phrases with their cadences; keys; large forms by `largeGroups`), `formPlan` (a large form's themes over its keys); `workTimeline` for named works. Shared by both form drills and `FormPiece`. |
| `generators/texture.ts` | Accompaniment patterns (M8c, ch. 14): name the pattern from the staff and step grid (read) or by ear (hear). The prompt's part names are neutral ("Broken chord", "Percussion"); the feedback's name them. |
| `generators/contrast.ts` | Contrast between sections (M8c, ch. 15): two sections of a tune play, the second with one element changed; name it (hear). The feedback says what changed and what stayed. |
| `generators/phrase.ts` | Phrases in combination (M8b, ch. 13): name what two to four generated phrases make, by eye (a phrase a row, numerals under the bass) or by ear (a timeline of numbered phrases); or which cadence ends one phrase. |
| `generators/popForm.ts` | Form in popular music (M8b, ch. 12): name a sketch's form from its numbered sections and chord chart, or by ear; simple or contrasting verse–chorus; whether a section is open or closed. |
| `generators/smallForm.ts` | Binary and ternary forms (M8d, ch. 24): one property of a random original piece at a time: its type, sectional or continuous, the binary principle; read (the score, numbered) or hear (a numbered timeline); a type question's piece is written out as played, so its shape doesn't give the form away. |
| `generators/largeForm.ts` | Sonata and rondo forms (M8d, ch. 25): name the form of a random original miniature from its plan (read) or by ear (hear, its large sections numbered), or the key of a theme or episode heard after the first section. |
| `generators/jazzChord.ts` | Jazz chords (M9a, ch. 31.1–31.6): name a chord from the staff (read) or its type by ear (hear), write it, or play it in any voicing with the root lowest. |
| `generators/jazzVoicing.ts` | Guide tones and voicings (M9a, ch. 31.7): spread or close, and the lower guide tone (read), spread or close (hear); write or play the 3rds and 7ths through a progression, by step or staying. Progressions come from `jazzProgressions.ts`. |
| `jazzProgressions.ts` | `JAZZ_PROGRESSIONS` in any key (M9b): ii–V–I, turnarounds, tritone substitutes, a 12-bar blues; `progressionChords`, `tritoneSubstitute`. Shared by two drills and `JazzVoicings`. |
| `generators/jazzProgression.ts` | Name a jazz progression (read, hear) or a tritone substitute (read) (M9b, ch. 31.8). |
| `generators/chordScale.ts` | Name, write or play a jazz scale; with `chords`, a scale that fits a chord, any that fits accepted (M9b, ch. 31.9–31.10). |
| `generators/sonority.ts` | Planing, pandiatonic or functional; the interval a chord is stacked in; polychords (M9b, ch. 32). |
| `generators/pcSetForm.ts` | Notes to numbers, normal form or prime form, entered as numbers (M9c, ch. 33.1–33.3). |
| `generators/setClass.ts` | Interval vectors, set classes and Z-relations (M9c, ch. 33.4–33.6). |
| `generators/setOperation.ts` | Tₙ and TₙI of a set, written or played, and finding n (M9c, ch. 33.7–33.8). |
| `rows.ts`, `processes.ts` | A row as notes on a staff or as a melody that keeps its shape (`rowMelody`); random patterns, versions side by side, lesson pattern text (M9d). Shared by drills and lesson widgets. |
| `generators/rowForm.ts` | Name a row form: its kind, by eye or ear, or its kind and number, by eye (M9d, ch. 34.1–34.2). |
| `generators/rowWrite.ts` | Work out a row form: typed, written or played in order (M9d, ch. 34.3–34.4). |
| `generators/process.ts` | Name a minimalist process, or how far a pattern has shifted; read or hear (M9d, ch. 35). |
| `generators/motive.ts` | Melodic alteration (M8a, ch. 11): how a later version of a motive is altered, by eye or by ear; or write an exact alteration (a `melody` answer, at any octave). |
| `generators/fugue.ts` | Fugal answers (M7d, ch. 30.8): real or tonal, by eye (read) or by ear (hear); or write the answer to a subject (a `melody` answer, at any octave), each wrong note explained by the tonal-answer rule. |
| `generators/voiceLeading.ts` | Four-part writing (M7a, ch. 26–27; chromatic chords, ch. 29, M7b): realize numerals in four parts (write, or play in; a `satb` answer, graded by the checker), find the one broken rule (read), and which of two playings has parallels (hear). |

Answer kind added in M7a: `satb` (four slots per chord, bass first; `null` where a voice is missing). Notated notes may carry a `voice`, drawn as a chorale.
Answer kind added in M7c: `counterpoint` (one pitch per slot of the species' rhythm). `Notation.lines`: parts on their own staves, each with its own rhythm.

Answer kinds added in M5b: `taps` (tap times in seconds from the rhythm's start, latency already removed) and
`rhythm` (`RhythmEvent`s). `Generator.placement: false` keeps a generator's questions out of the placement test.

Rhythm questions carry `timed` sound (`TimedSound`: notes and clicks in seconds, played by `AudioService.playTimed`)
instead of `audio` steps; notation columns carry `duration`, `rest`, `tie`, and `Notation.rhythm` the time
signature, a rhythm-only staff, explicit beams or a hidden time signature. A choice option can carry a `staff`.

*Built (M3b):* generators may have `focus(params, confusion)`, which narrows a drill's params to a confused pair
(interval, chord, chordAnalysis for qualities, cadence, scale, roman, scaleDegree, in M5 meter and rhythmErrors, noteValue for names and rests, intervalSize, intervalInversion, in M6a secondary, in M6b chromatic; not the M5b
tapping and writing generators, nor the M6a function, progression, figured bass and six-four ones); `framework/drill.ts` `focusDrill` builds the targeted drill
(that tier, narrowed, no harder tiers).

Answer kinds added in M2b: `steps` (a played sequence) and `keySignature` (placed accidentals). Every generator
also has `solve(question)`, the right answer, used by tests that answer every drill. Drill tiers can set
`targetMs` (timed drills: slow right answers count half).

Custom sets (M4b) don't define new drills: a set lists built-in drill tiers and modes (one block each), so it
runs, grades and counts towards mastery like Practice today. Its JSON file format is in
`ui/components/CustomSets/customSetFile.ts`.

### App state (`src/state/`) — Zustand
| Store | Holds | Persisted |
|---|---|---|
| `settingsStore` | MIDI input id, "play sound for my keyboard", capture mode + hold ms, QWERTY on/labels, theme, practice minutes; MIDI output id, channel, playback output (built-in / MIDI / both), keyboard echo (M3b); tap latency in ms, `null` until calibrated (M5b); `jazzNamer`, the Live Namer's jazz switch (M9a) | yes (IndexedDB) |
| `inputStore` | MIDI status, devices and outputs, output connected, loopback inputs left out / chosen input loops back, playback going to MIDI, held/sounding/latched notes, sustain, latch, QWERTY octave, audio status, `soundBlocked` (MIDI note arrived while audio locked), event log (last 40), last chord/sequence; written by `app/wiring.ts` | no |
| `keyStore` | the key in use: `chosen` (Sandbox key selector) and `detected` (KeyTracker in `app/wiring.ts`); `selectCurrentKey` = chosen ?? detected ?? C major. Used by the Live Namer and the dock's spelling (M1) | no |
| `progressStore` | SRS items (Map by id), recent mistakes and targeted sessions (M3b), finished lesson try-its (`lessonRecords`, M4), loaded from IndexedDB at startup; `recordSession` grades and saves a finished session (M2); `recordFocusSession` and `recordLessonSession` save one without grading (M3b, M4); `recordPlacement` seeds placed-out drill tiers (M4b) | IndexedDB tables (not `persist`) |
| `lessonStore` | when each lesson was first opened (M4): a lesson is *started* once opened, *done* once its try-it is finished (from `progressStore.lessonRecords`) | yes (`settings` table, row `lessons`) |
| `placementStore` | the placement test's last result and every lesson placed out of (M4b): placed lessons show *Placed out* and count as done | yes (`settings` table, row `placement`) |
| `customSetStore` | custom practice sets (M4b), loaded at startup; `save`, `remove`, `importSets` | `customSets` table (not `persist`) |
| `backupStore` | when the last backup was downloaded or restored (M4), for the "Last backup" reminder | yes (`settings` table, row `backup`) |

Backup and restore (M4, `state/backup.ts`): the whole database as one versioned JSON file, checked with zod before
anything is written; restore replaces or merges in one transaction, then reloads the stores. See
[guides/storage.md](guides/storage.md#backup-and-restore).

A running drill session is component state (`useDrillSession`), not a store: only the drill page needs it.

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
- `srs/mastery.ts` (M4): a drill's mastery from FSRS memory strength (new / learning / familiar at a 7-day
  interval / mastered at 21 days' stability), the best of its items; a chapter's share mastered.
- `srs/scheduler.ts`: `Scheduler` interface; ts-fsrs (FSRS-6 model, no short-term steps) is the only
  implementation and the only importer of ts-fsrs. Cards are plain data (epoch ms).
- `srs/items.ts`: SRS item = drill × tier × mode; session accuracy → rating; next-tier unlocking.
- `srs/practice.ts`: Review due queue; Practice today (about 50% due reviews, 30% weak spots, 20% new material in
  course order, rotating modes within a two-chapter window).
- `srs/placement.ts` (M4b): a placed-out item: a new card reviewed "easy" until its interval reaches three weeks,
  then moved so its last review is now. Pure.
- `srs/weakSpots.ts` (M3b): ranks confusions (topic + pair, both ways round) by age-weighted mistakes (half-life two
  weeks); a targeted session at 90% or better clears one; six-week trend. Pure.
- `state/progressRepo.ts` + `progressStore.ts`: load items and the last eight weeks of mistakes and every targeted
  session; save a session (item, session, attempts, mistakes) in one transaction. A targeted (weak-spot) session
  is saved without an SRS item, as item id `weak:<key>` (`recordFocusSession`): practice-only, no schema change.

### UI (`src/ui/`, `src/pages/`)
- *Built (M0):* `AppShell` (header, nav, MIDI indicator, banner, piano dock), `PianoKeyboard`
  (presentational; pointer events per pointer id → multi-touch and glide; latch toggles), `KeyboardDock`
  (piano connected to MidiService, latch controls, sound prompt), `SoundPrompt`, `MidiBanner`, `MidiMonitor`, `Button`.
- *Built (M1):* `Staff` (VexFlow drawing of treble/bass/alto/tenor/grand staffs with key signatures; VexFlow is
  loaded on demand by `loadStaffRenderer.ts`, and only `renderStaff.ts` imports it), `StaffEntry` (write notes by
  click, keys or playing; editing rules in the pure reducer `entryModel.ts`, input mapping in `entryInput.ts`),
  `RomanNumeral` (stacked figured bass), `KeySelect`, `LiveNamer/NamerReadout`. Guide: [guides/notation.md](guides/notation.md).
- *Built (M2a):* `Drill/` — `DrillRunner` (progress, prompt, input, feedback), `PromptView`, `ChoiceAnswer`
  (number keys), `StaffAnswer` (StaffEntry + Check), `PlayAnswer` (collects played notes), `FeedbackPanel`,
  `SessionSummary`; pages `DrillsPage`, `DrillPage` (`/drills/:id?mode=&tier=&questions=`), `PracticePage`
  (`/practice`, `?only=review`); Home shows Practice today and Review due.
- *Built (M2b):* `KeySignatureEntry` (place sharps/flats on a staff; key handling in `keySignatureModel.ts`),
  `Drill/StepsAnswer` (play a sequence), `Drill/KeySignatureAnswer`; letter-key answers in `ChoiceAnswer`; slow
  answers in `FeedbackPanel` and `SessionSummary`; spelling buttons in `StaffEntry`.
- *Built (M3a):* `CircleOfFifths`, `ChordLadder` (Sandbox tabs, `?tab=circle|ladder`); "Without the cadence" in
  `PromptView`.
- *Built (M6a):* `ProgressionBuilder` (Sandbox tab `?tab=progression`): a progression typed as numerals, chosen
  from a palette (the flowchart's usual next chords are marked) or played in (named as the Live Namer names it),
  voiced in four parts on a grand staff with each chord's function and the steps against the flowchart; Play,
  tempo, and MIDI export with the voicing and lengths. The typed text is its one source of truth.
- *Built (M7a):* four voices on a staff: a grand-staff `StaffNote` may carry `voice` (soprano/alto up top, tenor/bass
  below, stems up and down, each voice drawn as its own VexFlow voice). `SatbEntry` writes them (pure reducer
  `satbModel.ts`: played notes go to voices by register, the student can move a note to another voice, which locks
  that chord's assignment). `VoiceLeadingChecker` (Sandbox tab `?tab=voices`, and in lessons) runs the engine's
  `checkVoiceLeading` over every run of complete chords and marks the notes and lists the findings.
  `Drill/SatbAnswer` (the `satb` answer). Lesson widget `PartWriting` (the checker, with a progression to fix and a
  chapter's rules); `Example` draws chorales (`satb`) with mistakes marked (`wrong`).
- *Built (M7b):* non-chord tones: a voiced `StaffNote` may carry `nct` (drawn as two beamed eighths, a suspension
  tied over); `SatbEntry` keeps them beside the notes and, with `offerNcts`, shows the NCTs that fit the selected
  note as buttons ("pick and place"); `notesLocked` (the embellish drill) allows only NCTs. `VoiceLeadingChecker`
  passes them to the checker and plays the eighths (`playTimed`). In lessons, `E4(F4)` and `(F4)E4` write an NCT.
- *Built (M7c):* parts on their own staves: `StaffModel.lines` (each a clef, a name and notes with whole, half or
  quarter values, rests, ties, marks and the slot a click selects) is drawn by `Staff/renderLines.ts`, one stave per
  bar per part, the bars sized by their busiest part (`Staff/lines.ts`); a long score scrolls sideways.
  `Counterpoint/CounterpointEntry` writes a counterpoint (pure reducer `cpModel.ts`: one note per slot, letters,
  clicks and played keys write the next note); `CounterpointChecker` (Sandbox tab `?tab=counterpoint`, with c.f.,
  species and side pickers and "Show a solution"; and in lessons) marks and lists the checker's findings.
  `Drill/CounterpointAnswer`. Lesson widget `Counterpoint` (a c.f., a species, a line to study or fix; `species={5}`
  shows a florid line, unchecked).
- *Built (M7d):* staff lines also draw eighths and sixteenths, dotted or not, beamed by the beat; the first bar's
  notes start after the parts' names (`linesHead`). Lesson widgets `InventionExposition` (pick a theme; the
  exposition in two parts with its plan and the adjustments, each switchable, marked and explained) and
  `FugueAnswer` (a subject, its answer with the changed notes marked, optionally the real answer it doesn't use;
  `quiz` hides the answer until asked).
- *Built (M8a):* a staff-line note may carry a label above and below (`above`, `below`: NCT labels, numerals
  under the bass), drawn as VexFlow annotations and read out by `describeStaff`, and a `cursor` (the gap to write
  in). Lesson widgets `MelodyExample` (a melody over chords, its NCTs labelled and explained, or letters such as
  a and a′; `quiz` hides the analysis until asked) and `MotiveTransformer` (pick a motive and an alteration; both
  on one clef, played and explained).
- *Built (M8b), the annotated playback engine:* `Timeline/usePlayback.ts` (`usePlayback` plays timed notes, or a
  window of them, and keeps when time 0 is heard, from `playTimed`'s `onStart`; `usePlayhead` turns that into the
  beat sounding, once an animation frame, with `engine/timeline.ts`) and `Timeline/FormTimeline` (rows of spans to
  scale, the one sounding highlighted, a playhead, "Now playing" in a live region; a row of many short spans drawn
  as a chord chart, a line per section and a cell per bar; spans of the first row can be buttons). A question's
  `prompt.timeline` and `feedback.timeline` are drawn by `PromptView` and `FeedbackPanel`, following the sound
  `useDrillSession` plays (it records `onStart` and whose sound it was). Staff lines wrap onto systems
  (`barsPerSystem`, also on `Notation`), each with its clefs and key signature. Lesson widgets `PhraseDiagram`
  (phrases a row on the staff, letters, cadences and numerals, the timeline below, click a phrase to hear it;
  `elide`, `quiz`) and `PopSketch` (a song sketch's timeline and chord chart, a section's melody as a lead sheet,
  open or closed, the form explained; click a section to hear it).
- *Built (M8c):* stems on a part staff go by where the notes sit (single notes, chords and beamed groups), and a
  staff-line note may be a chord (`also`). `StepGrid` (a row a part, a cell a sixteenth, a block of rows a bar; the
  step sounding marked as it plays) on texture prompts and feedback (`prompt.grid`, `feedback.grid`). Lesson
  widgets `PatternPlayer` (a pattern on the staff and grid with its chords' timeline; with `patterns`, the player:
  choose the pattern and progression, change the tempo, mute parts; `quiz`) and `ContrastExample` (sections of a
  tune on a timeline, click one to hear it, a table of the elements with each change marked; `quiz`).
- *Built (M8d):* lesson widgets `FormPiece` (an original piece from `content/forms.ts`: its timeline, repeats played,
  sections clickable; for a small form the score with the phrase sounding marked; the form explained; `quiz`
  numbers a small form's phrases as played, or its sections with `numbered="sections"`, or a large form's sections,
  until "Show the form") and `WorkTimeline` (a named work's sections, themes and keys as a
  timeline a beat a bar and as a table, with its source and IMSLP links; no sound). `Staff`'s `fitBars` keeps a
  piece's score inside its box.
- *Built (M9a):* lesson widgets `JazzChords` (symbols stacked on a staff, playable), `JazzChordExplorer` (type or
  choose a symbol: its notes on the staff and in a table by number) and `JazzVoicings` (a progression in any key as
  guide tones, spread or close voicings). `ChordNamer` takes `jazz`, and the Live Namer has a "Jazz chords" switch.
- *Built (M9b):* `ChordScaleExplorer`, `JazzScales`, `BebopBlocks` (ch. 31), `Planing`, `StackBuilder` and
  `PolychordBuilder` (ch. 32). `JazzVoicings` puts a long progression on several lines and plays half-bar chords.
- *Built (M9c):* `SetTheory/SetCalculator` with `PitchClassClock` (the set as a shape, HTML buttons for the hours), in
  the Sandbox tab `?tab=sets` (`live`: it follows held notes) and in lessons as `PitchClassSets`; `SetClassTable`;
  `Drill/NumbersAnswer` for the `numbers` answer kind.
- *Built (M9d):* `ToneRow/ToneRowTool` (type, play in or draw a row; any of its 48 forms, the matrix with form labels as
  buttons, groups and their set classes), in the Sandbox tab `?tab=rows` and in lessons as `ToneRow`; `ProcessPlayer`
  and `PhasePlayer` (ch. 35), which light up the notes as they sound.
- *Built (M9d review), writing on a phone:* `Staff` takes `minWidth` and scrolls when its box is narrower; `StaffEntry`
  keeps the selected note in view. `StaffEntry/EntryHelp` (help text of a fixed height) and `usePress` (a touch counts as
  a click, so a swipe only scrolls) are shared with the other note entries.
- *Built (M3b):* `MidiExport` (click to save a .mid, or drag it out: Chrome's `DownloadURL` drag data) on drill
  prompts and feedback (`Drill/exportNotes.ts`: the sound as played, or the notation for silent prompts), the
  Live Namer's last held chord, the circle of fifths (the key's I–IV–V–I) and the chord ladder (the last chord, or
  all seven); `Recorder` (Sandbox: Record / Stop / save the take).
- *Built (M3b), weak spots:* `WeakSpotsPage` (`/weak-spots`: by topic, trend bars, Practise links), `WeakSpots/`
  (`Trend`, labels, `targeted.ts`), `useWeakSpots`; targeted runs on `DrillPage` (`?focus=`) and in Practice today;
  a weak-spots card on Home.
- *Built (M4a), lessons:* `LessonPage` (`/course/:id`: book sections, the MDX text, `Lesson/TryIt`, the lesson's
  drills with mastery, further reading with the book section first (optional: lessons stand alone), previous/next), `CoursePage` (`/course`: chapters, lessons with status,
  drill mastery, later chapters by milestone; `Course/courseProgress.ts`). `Lesson/` holds what lesson MDX can use
  (`lessonComponents.ts`): `Example` (a staff with labels under notes or between them, and a play button;
  `LabelledStaff`), `Keys` (a small piano), `DeeperDive`, and the widgets `NoteExplorer` (what you play, in any
  clef, with registers and enharmonics), `ScaleBuilder` (major and minor forms with W/H steps and degrees),
  `KeySignatureExplorer` (circle of fifths + facts) and `IntervalExplorer` (size, half steps, inversion); M4b
  adds `ChordExplorer` (any triad, sus or seventh chord: members, symbol, stacked 3rds, inversions and figures),
  `ChordNamer` (the Sandbox's live namer), `DiatonicChords` (the chord ladder with a `KeyPicker`) and
  `CadencePlayer` (PAC, IAC, HC, PC and DC voiced in four parts, the cadence drill's voicing); M6a adds
  `HarmonicFlowchart` (the key's chords by function; after each choice the usual next chords stay lit),
  `FigureConverter` (a chord and an inversion: bass, full intervals, figures as written, numeral) and
  `TonicizationVisualizer` (a secondary chord built step by step from its target, with its outside notes); M6b
  adds `MixturePalette` (a major key's chords beside those it borrows from the parallel minor, heard in a short
  progression, with the borrowed notes as degrees), `NeapolitanExplorer` (N⁶ against ii⁶ and iv in a cadence, to
  V or through the cadential six-four) and `AugmentedSixthBuilder` (It, Fr, Ger and EnGer built from ♭6̂ and ♯4̂,
  resolved, and the German sixth heard as V⁷ of ♭II), on `voicedProgression.ts` (numerals voiced with
  `voiceAnalysed`, labelled); M6c adds `PivotFinder` (two keys, their relation, every pivot by kind, a voiced
  modulation through the chosen one, and a link that opens it in the progression builder). A label with a line
  break stacks two lines under the staff (a pivot's two numerals; `vi=G: ii` in MDX).
  Guide: [guides/lessons.md](guides/lessons.md).
- *Built (M4a), backup:* `Backup/BackupSection` (Settings: download, restore with merge or replace) and
  `Backup/BackupReminder` (Home: progress but no backup in 30 days). M4b: `Backup/ClearProgressSection`
  (Settings: clear progress, optionally the settings, after offering a backup) and `Drill/ResetDrill` (drill
  page: forget one drill). Both use `state/clearProgress.ts`.
- *Built (M5a), rhythm:* `Staff` draws durations when columns have them (`StaffColumn.duration`, `rest`, `tie`;
  `StaffModel.rhythm`: time signature, a one-line rhythm-only staff, explicit beams): stems, flags, dots, ties,
  tuplets (VexFlow `Tuplet`), beams by the beat (engine `beamGroups`) and bar lines. `Rhythm/Metronome` and
  the lesson widget `Lesson/RhythmExample` (which plays through the engine's `rhythmPlayback`, and takes a `pickup`, `accents` and `swing`). In drills,
  `PromptView` and `FeedbackPanel` play a question's `timed` sound, and `ChoiceAnswer` draws an option's `staff`
  in its button ("which rhythm did you hear?").
- *Built (M5b), tapping and writing rhythms:* `StaffEntry` gets a rhythm mode (`rhythm` prop: a palette and number
  keys for values, dot, rest, tie, triplet; a rhythm-only staff; `rhythmStatus` counts the beats); `Drill/RhythmAnswer`
  and `Drill/TapAnswer`; `Tap/useTapRun` (clicks, then taps on Space or any key, timed on the performance clock),
  `Tap/TapTimeline` (taps against the rhythm, in `FeedbackPanel`) and `Tap/TapCalibration` (Settings → Tap timing).
- *Built (M6b):* `Drill/MelodyAnswer`: StaffEntry's pitched rhythm mode for the `melody` answer (melodic dictation).
- *Built (M10):* `Drill/BassNumeralsAnswer`: StaffEntry on a bass staff and a numeral per chord, for the `bassNumerals`
  answer. A `Notation` with `labels` is drawn by `FeedbackPanel` with `LabelledStaff`, the numerals under the chords.
  A lesson with no book `sections` is an extra (`lessonHasSection`); its drills' `section` is the chapter's number.
- M4b: `Placement/placementPlan.ts` (pure: the placement test's questions per lesson and its adaptive scoring;
  from M5b chapter 4 too, one question per lesson, never from a `placement: false` generator).
- M4b: `Practice/BlockSession` (runs a list of blocks: Practice today, Review due and custom sets) and
  `CustomSets/customSetFile.ts` (pure: a set's blocks, the JSON file format and its checks).
- Pages: Home, Course map, Lesson, Placement test (M4b), Drill, Practice, Custom sets: list, edit, run (M4b),
  Weak Spots, Sandbox, Settings.

### Content (`src/content/`)
- `curriculum.ts` (M4) — the book's 35 chapters (title, link, the milestone that brings them) and the lessons:
  id, book sections, summary, further-reading topic, try-it drill. Drills belong to the lesson whose sections
  include the drill's `section`. Drives the course map and the placement test (M4b).
- `lessons/chNN/<lesson id>.mdx` (M4) — lesson text: Markdown with tables and footnotes (`remark-gfm`) and the
  components in `ui/components/Lesson/lessonComponents.ts`. Compiled by `@mdx-js/rollup` (vite.config.ts) and
  loaded on demand by `lessonContent.ts` (one chunk per lesson). Not formatted by Prettier.
- `reading.ts` (M4) — "Further reading" links per topic in every source of `docs/SOURCES.md`, all checked.
- `drills/*.json` — drill definitions.
- `cantusFirmi.ts` (M7c) — the cantus firmi as data (Fux's six and originals: id, source, final, mode, notes as text).
- `fugueThemes.ts` (M7d) — original fugue subjects and invention themes as data (id, key, melody as text; a theme's
  landing note).
- `motives.ts` (M8a) — original motives for the alteration drill and the transformer (id, key, melody as text).
- `phrases.ts` (M8b) — original two-bar phrase openings and cadential endings in C major (melody and chords as text;
  an ending's cadence).
- `popSections.ts` (M8b) — original pop-song sections in C major, in sets (a song's verse, pre-chorus, chorus and
  bridge; a tune's A, B and C; a blues): chords a bar, melody, comping pattern.
- `textureProgressions.ts` (M8c) — common four-bar progressions for the accompaniment patterns (Roman numerals),
  each with the chorale texture's harmony, two chords a bar.
- `forms.ts` (M8d) — original pieces in binary, ternary, sonata and rondo forms (as `exercises/forms.ts` text), and
  named public-domain works as sections, bars and keys with the source of the bar numbers and an IMSLP link.

---

## 4. Key flows

**Pressing a key (M0):**
1. KeyStep sends `[0x90, 60, 100]` → `MIDIInput.onmidimessage` → `parseMidiMessage` → `MidiService.press(60, 'midi')`.
   (The on-screen piano and computer keyboard call `press(…, 'onscreen' | 'qwerty')` directly.)
2. MidiService updates its `NoteTracker`, emits `noteOn`, feeds sequence + chord capture, and notifies state listeners.
3. `app/wiring.ts`: logs the event in `inputStore`, plays it via AudioService (if "play sound" is on), and patches
   `held`/`sounding` → `PianoKeyboard` re-renders the key. On release, notes that stop sounding get `audio.noteOff`.

**Answering a drill (play mode, M2):**
1. `startSession` asks the generator for question 1 (seeded RNG); `DrillRunner` draws its prompt (staff) and a
   `PlayAnswer` input.
2. User plays on KeyStep → MidiService `chord` event(s) → `PlayAnswer` collects notes until it has enough.
3. `answerQuestion` → `generator.check()` compares by pitch (spelling isn't the skill here) and builds feedback with
   the expected spelling → `FeedbackPanel` (notated answer and yours, "Hear the answer").
4. After the last question: `progressStore.recordSession` → rating → FSRS → next due date; the item, session,
   attempts and mistakes are saved in one IndexedDB transaction → the summary shows the next review.

**Live Namer (sandbox, M1):** `inputStore.sounding` (+ latched notes) → `nameNotes(midis, key)` (engine/namer.ts:
`identifyChord` → spelled pitches, symbol, inversion, Roman numeral, other readings) → `Staff` (grand staff) and
`NamerReadout`. The key comes from `keyStore`: the user's choice, or `KeyTracker`'s guess from recent `noteOn`
events (run in `app/wiring.ts`). The dock's "Playing:" line spells with the same key.

**Writing on the staff (StaffEntry, M1):** click → `hitTest` against the layout the renderer reported → `toggleAt`
action → `entryReducer` (pitch from `pitchAtPosition`, using the key signature) → `onChange(columns)`. Keys map to
actions in `entryInput.ts`; played chords arrive as MidiService `chord` events and are spelled with `spellNotes`.
While a StaffEntry has focus, the QWERTY adapter ignores keys from inside it (`data-note-entry`).

**Tapping a rhythm (M5b):** Start, Space or a key → `useTapRun` → `audio.playTimed([], clicks, { onStart })` →
`onStart(originMs)` → timers switch the pad to "Tap!" at the count-in's end and finish after the rhythm's length →
taps from `keydown` (Space, capture phase) and MidiService `noteOn`, both `performance.now()` ms → times =
`(tap − origin)/1000 − countIn − latency` → `{ kind: 'taps', times }` → `rhythmTapGenerator.check` → `gradeTaps` →
`FeedbackPanel` with `TapTimeline`.

**MIDI export (M3b):** a component builds timed notes (`stepsToNotes` from what it plays, or `TakeRecorder` from
what you played) → `MidiExport` → `writeMidiFile` → bytes → a download through a temporary link, or, when dragged,
a `DownloadURL` (`audio/midi:name.mid:data:…`) that Chrome writes wherever it's dropped (a DAW, a folder).

**Following playback on a timeline (M8b):** `PopSketch` → `usePlayback().play(notes, { from, to })` → `clip` (the
window, moved to 0) → `AudioService.playTimed` → the scheduler books the notes on the audio clock → `onStart(ms)`
(when time 0 is heard, `performance.now()` clock) → `origin = ms − from` → `usePlayhead`: each animation frame,
`beatAt(timeline, (now − origin)/1000)` until the window ends → `FormTimeline` highlights `spanAt` in each row, moves
the playhead and says "Now playing: …"; `PhraseDiagram` also marks the sounding phrase's notes on the staff. Drills
do the same with `useDrillSession`'s `playing` (origin and whether the prompt's or the feedback's sound).

---

## 5. Storage (IndexedDB)

| Store | Key | Contents |
|---|---|---|
| `settings` | store name (`"settings"`, `"lessons"`, `"placement"`, `"backup"`) | `{ id, state, version }`: a persisted store's data and its schema version: the settings (built, Dexie schema v1), lessons opened and last backup date (M4), placement results (M4b) |
| `srsItems` | `drillId/tier/mode`; index drillId | SRS item: FSRS card (plain numbers), introduced, last accuracy, next tier unlocked (built, v2) |
| `sessions` | auto; indexes itemId, date | one finished session: total, correct, accuracy, rating, median time (built, v2); targeted weak-spot sessions use item id `weak:<key>` (M3b), lesson try-its `lesson:<lesson id>` (M4) |
| `attempts` | auto; indexes sessionId, drillId, date | one answered question: question id, correct, ms (built, v2) |
| `mistakes` | auto; indexes sessionId, drillId, topic, date | one wrong answer: topic, expected, given (built, v2) |
| `customSets` | id (a UUID) | a custom practice set: name, questions per block, entries (drill, tier, mode), created and updated dates (M4b, v3) |

The browser is asked to keep this database (persistent storage, M3b) after the first saved session, and it can be
downloaded as a backup file and restored (M4).
The database is `undertone`, defined in `src/state/db.ts` with Dexie: v1 `settings` (M0), v2 the progress tables
(M2), v3 `customSets` (M4b). Placement results are a `settings` row (M4b), not a table. Only `state/progressRepo.ts` reads and writes the progress tables. Schema changes need a new `db.version(n)` and, if rows change shape, an `.upgrade()`.
A persisted store's own shape changes bump its `persist` `version` and add a `migrate`.

---

## 6. Extending the app

- **New drill using an existing generator:** add a JSON file in `src/content/drills/`. No code.
- **New question type:** add a generator in `src/exercises/generators/`, register it, add engine tests.
- **New chapter:** add book-exercise fixtures → engine support → generators → drill JSON → MDX lessons →
  entries in `curriculum.ts`. The placement test picks up new lessons by itself (each needs a drill with a read,
  hear or write mode).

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
  E -. Vercel: every PR .-> P[preview URL]
  F -. Vercel: merge to main .-> Q[production URL]
```
Local hooks and CI call the same npm scripts (`check` is the full gate). Details: PLAN §10a. Vercel's GitHub
integration builds the static site (`vercel.json`) on its own, beside CI: previews for PRs, production from
`main`, which only changes through PRs that passed CI. Details: [guides/ci-cd.md](guides/ci-cd.md).

## 8. Status

| Area | Status |
|---|---|
| Scaffold, MidiService, AudioService, on-screen/QWERTY input (M0) | **built** (MIDI out in M3b; latency calibration in M5b) |
| Engine core, Staff, StaffEntry, Live Namer (M1) | **built** (rhythm in StaffEntry in M5b; secondary and borrowed numerals in M6a; multi-voice → M7) |
| Exercise framework, drill data, SRS, mistakes, Practice today, interval drills, e2e (M2a) | **built** |
| Note naming/writing, key signatures, scales, sight-reading, two-step spelling (M2b) | **built** |
| Chords, Roman numerals, cadences, functional ear training, circle of fifths, chord ladder (M3a) | **built** |
| Weak Spots, targeted drills, MIDI export/out, persistent storage (M3b) | **built** |
| Lessons (ch. 1–3, 5), course map, backup and restore (M4a) | **built** |
| Lessons (ch. 6–8), placement test, custom sets, clear progress (M4b) | **built** |
| Rhythm engine, rhythm on the staff, timed playback, metronome, rhythm drills, lessons (ch. 4) (M5a) | **built** |
| Tapping and latency calibration, rhythm in StaffEntry, writing and dictation drills, ch. 4 placement (M5b) | **built** |
| Harmony part 1: progression and function, figured bass, secondary chords, progression builder, lessons (ch. 9, 16–18) (M6a) | **built** |
| Harmony part 2: mixture, Neapolitan, augmented sixths, melodic dictation (M6b) | built |
| Harmony part 3: modulation, pivot-chord finder (M6c) | built |
| Voice-leading checker part 1: four-part entry, the checker, drills, lessons (ch. 26–27) (M7a) | built |
| Voice-leading checker part 2: non-chord tones, chromatic chords (ch. 28–29) (M7b) | built |
| Species counterpoint (ch. 30.1–30.6) (M7c) | built |
| Invention expositions and fugue analysis (ch. 30.7–30.8) (M7d) | built |
| Analysis & form part 1: non-chord tones in a melody, motives and phrases (ch. 10–11) (M8a) | built |
| Analysis & form part 2: phrases in combination, pop forms, the annotated playback engine (ch. 12–13) (M8b) | built |
| Analysis & form part 3: accompaniment textures, the clave and pattern player, contrast between sections (ch. 14–15) (M8c) | built |
| Analysis & form part 4: binary, ternary, sonata and rondo forms (ch. 24–25) (M8d) | built |
| Jazz part 1: chord symbols, guide tones and voicings (ch. 31.1–31.7) (M9a) | built |
| Jazz part 2: progressions and chord-scales (ch. 31.8–31.11); impressionism (ch. 32) (M9b) | built |
| Set theory (ch. 33) (M9c) | built |
| Serialism and minimalism (ch. 34–35) (M9d) | built |
| Harmonic dictation, with an extra lesson in ch. 9 (M10) | built |
| Performance markings (`engine/markings.ts`, `renderMarkings.ts`), with an extra lesson in ch. 4 | built |
