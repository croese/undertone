# MIDI and input

## 1. What it does
Turns every way of playing (a MIDI keyboard, the on-screen piano, the computer keyboard) into one stream of
`NoteEvent`s, and keeps track of what's held and sounding. See [ARCHITECTURE §3 IO](../ARCHITECTURE.md#io-srcio).
Everything lives in [`src/io/midi/`](../../src/io/midi/).

## 2. How it works
**The key idea:** one service, three front doors. `MidiService.press(midi, source)` / `release(midi, source)` are
the only way notes get in. The Web MIDI handler calls them with `source: 'midi'`, the piano component with
`'onscreen'`, the keyboard adapter with `'qwerty'`. Everything after that is identical.

Main path for a KeyStep key press:
1. [`MidiService.init()`](../../src/io/midi/MidiService.ts) calls `navigator.requestMIDIAccess({ sysex: false })`. Chrome
   shows a permission prompt. The resulting `MIDIAccess` has an `inputs` map and fires `onstatechange` on
   hot-plug; `attachInputs()` sets `onmidimessage` on the inputs we listen to (one, or all).
2. A **MIDI message** is 3 bytes: status, data1, data2. Status `0x9n` = note on (channel n), data1 = note
   number (60 = middle C), data2 = velocity. `0x8n` = note off. `0xBn` = control change: CC64 is the sustain
   pedal (value ≥ 64 = down). Note-on with velocity 0 means note-off. [`parseMidiMessage`](../../src/io/midi/midiMessage.ts)
   decodes this. We ignore the channel.
3. `press()` records which source holds the key, updates the [`NoteTracker`](../../src/io/midi/noteTracker.ts)
   (held vs. sounding, see below), emits `noteOn`, and feeds the two capture machines.
4. [`app/wiring.ts`](../../src/app/wiring.ts) is subscribed: it logs the event, plays it, and copies the snapshot
   into `inputStore`, so the piano re-renders.

**Held vs. sounding.** `held` = keys physically down. `sounding` = held plus keys released while the sustain
pedal is down. The piano lights `sounding` (lighter) and `held` (stronger, with a dot); audio stops a note
when it leaves `sounding`; chord capture uses `held`.

**Chord capture** ([`chordCapture.ts`](../../src/io/midi/chordCapture.ts)), a setting:
- *On release*: the union of all keys pressed during one gesture is submitted when every key is up. Rolled
  chords work.
- *On hold*: submitted when the set has been unchanged for `holdMs` (300 ms default) after a note was
  *added*. Notes landing within ~60 ms count as simultaneous because the timer restarts on each change.

**Sequence capture** ([`sequenceCapture.ts`](../../src/io/midi/sequenceCapture.ts)): ordered note-ons with
timestamps, emitted after a 1.5 s pause with nothing held (or on `flushSequence()`). Drills (M2) use it for
melodies and scales.

**Latch mode**: for mouse and computer keyboard, where you can't hold several keys. Each press toggles a key;
Submit (Enter) emits one `chord` event and releases them; Escape clears. MIDI hardware is unaffected.

**Computer keyboard** ([`qwerty.ts`](../../src/io/midi/qwerty.ts), [`qwertyAdapter.ts`](../../src/io/midi/qwertyAdapter.ts)):
matched on `KeyboardEvent.code` (physical position), so AZERTY works. A held key remembers which note it
started, so an octave shift (Z/X) mid-press still releases the right note. On window blur all keys release
(keyup never arrives after Cmd+Tab).

**On-screen piano** ([`PianoKeyboard.tsx`](../../src/ui/components/PianoKeyboard/PianoKeyboard.tsx)): one
pointer-event handler on the container; each `pointerId` holds one note, so multi-touch chords and glides work.
Touch pointers are implicitly captured by the first element they touch; we release capture so `pointerover`
fires on the next key.

**Writing on the staff pauses the computer piano** (M1). A `StaffEntry` needs letter keys for note names, so its root
element carries `data-note-entry`, and `isTextEntryTarget` in `qwerty.ts` treats anything inside it like a text
field. The dock watches focus (`useFocusWithin`) and says "Computer keys paused…". StaffEntry itself listens for
`chord` events (from chord capture or latch Submit) while focused, so the MIDI keyboard and on-screen piano still
enter notes. See [notation.md](notation.md).

**Playing an answer in a drill** (M2). [`PlayAnswer`](../../src/ui/components/Drill/PlayAnswer.tsx) subscribes to
`chord` events and adds up their notes until it has as many as the question needs, so an interval can be played as
two notes together (one chord event) or one after the other (two). With chord capture "on release", each event
comes when you let go of the keys. Number keys 1–9 pick multiple-choice answers; they aren't piano keys. For interval
sizes you type the size, two digits from 10 up.

**Writing an answer by playing.** A played note on a staff is spelled by context. When the prompt names the note, the
answer's `playedAs` gives that spelling instead (inverting intervals: D♯, not E♭). Typed and clicked notes aren't changed.

**Playing a sequence** (M2b: scales, sight-reading). [`StepsAnswer`](../../src/ui/components/Drill/StepsAnswer.tsx)
needs to know where one step ends. For single notes it counts each `noteOn` as a step, so legato playing (holding one
key while pressing the next) works; chord capture "on release" would merge those into one chord. For chords it takes
each `chord` event (chord capture, or latch Submit) as a step.

**Low and high notes** (M2b). A play question puts the whole octaves around its notes in `inputStore.pianoFocus`;
the dock passes that to `PianoKeyboard`'s `showRange`, which scrolls them into view (centred) if they aren't
already. A wrong answer that's the right note in another octave, for a note outside C3–C6 (the KeyStep's default
range), gets a hint about the octave buttons (`withOctaveHint` in `exercises/generators/shared.ts`).

**Letter keys as answers** (M2b). Note-naming questions take A–G as answers, but those are also piano keys (A = C4).
`ChoiceAnswer` listens in the **capture** phase on `window` and stops the event when a key matches an option, so the
QWERTY adapter (a bubble listener on `window`) never sees it. Other keys still play.

**Tapping rhythms** (M5b). [`useTapRun`](../../src/ui/components/Tap/useTapRun.ts) runs one tapping attempt for the
rhythm drills and the calibration: it plays the clicks with `AudioService.playTimed`, then records a tap for every
<kbd>Space</kbd> (a capture-phase `keydown` on `window`, so a focused button doesn't also click) and every `noteOn`,
from any source. Times line up because both clocks are the same: key events' `timeStamp` and MIDI events' `time`
are `performance.now()` milliseconds, and `playTimed`'s `onStart` says when its time 0 is heard on that clock (see
the [audio guide](audio.md)). A tap's time in the rhythm is `(tap − origin)/1000 − countIn`. Taps more than half a
beat before the rhythm (tapping along to the count-in) are dropped. When idle, the first Space or key starts the
run.

**Tap latency calibration** (M5b, Settings → Tap timing). There is always some delay between a click being
*scheduled* and a tap *arriving*: audio output (Bluetooth headphones can add 150 ms or more), the keyboard or MIDI
interface, and the tapper's habit. [`TapCalibration`](../../src/ui/components/Tap/TapCalibration.tsx) plays 16 clicks
at 100 bpm; the engine's `estimateLatency` pairs each tap with the nearest click (within half a beat), skips the
first bar and takes the median offset (the median ignores stray taps; the median distance from it says how
steady the taps were). "Use 45 ms" saves `tapLatencyMs` in settings, and `TapAnswer` takes it off every tap. One
value covers every input: the output side is usually the biggest part, and it's the same for all of them.

**MIDI output** (M3b). MidiService also lists `MIDIAccess.outputs`; `selectOutput(id)` picks one, and
`sendNote(midi, velocity, channel)` / `sendSustain` send to it (a note-on is `0x90 | channel−1`, a note-off
`0x80 | channel−1`, sustain CC64 `0xB0 | channel−1, 64, 0 or 127`). It remembers the notes it started, so
`stopOutput()` can end them when the output, channel or echo setting changes, and on dispose. What gets sent is
decided in [`wiring.ts`](../../src/app/wiring.ts): the app's playback through AudioService's route
([audio guide](audio.md)), and your own playing only if "Also send what I play" is on. That's off by default:
if the output is the keyboard you play (most send and receive on one port), its own sound plus the echo plays
every note twice, and a synth that echoes MIDI back would loop.
Since M8c, the app's drums go on channel 10 (General MIDI drums) whatever channel is chosen. The synth lead (the
contrast drill's timbre change) always plays on the computer, even with "MIDI output only": it isn't sent to MIDI
out. Exported .mid files put drums on channel 10 and the synth lead on channel 2 (`MidiFileNote.channel`).
For a DAW on the same computer, use a virtual port: the IAC Driver on macOS (Audio MIDI Setup → MIDI Studio), or
loopMIDI on Windows.

**Loopback ports.** A virtual port is an output *and* an input with the same name ("IAC Driver Bus 1"), and
whatever is sent to it comes straight back in. Without care, the app would hear its own playback as you playing:
a play-mode drill would take the question's notes as your answer, and the built-in piano would sound them anyway.
MidiService guards against this in two ways:
- *Skip the port.* While an output is chosen and you're listening to all inputs, `attachInputs` leaves out any
  input with the same name **and** manufacturer as that output (`isLoopback`), and `selectOutput` re-runs it.
  Settings says which input is left out (`ignoredInputs` in the state).
- *Drop exact echoes.* Everything sent goes through a private `send`, which records the message (note-on, note-off
  or pedal, with its channel and note) **before** sending it, since a loopback can deliver the echo before
  `send()` returns. An incoming message matching one sent within `ECHO_WINDOW_MS` (50 ms) is dropped, and each
  sent message cancels at most one echo. A real key press on that port, or the same note played later, still
  counts.

If you pick that input yourself, it's used: a keyboard with its own sound is also one port both ways, and
"skip by name" can't tell the two apart. The state's `inputLoopsBack` is then true and Settings shows a warning;
the echo filter still applies.

**MIDI files** (M3b). [`midiFile.ts`](../../src/io/midi/midiFile.ts) writes a Standard MIDI File: an `MThd`
header (format 0, one track, 480 ticks per quarter note) and an `MTrk` chunk of events, each after a delta time in
ticks written as a variable-length quantity (7 bits per byte; the high bit says another byte follows). Seconds
become ticks at the file's tempo (120 bpm unless set), so at that tempo in a DAW the notes land where they were
played. [`takeRecorder.ts`](../../src/io/midi/takeRecorder.ts) turns note events into timed notes for the
Sandbox recorder, holding notes under the sustain pedal. `MidiExport` turns the bytes into a download or a
drag (the [notation guide](notation.md) doesn't cover it; see ARCHITECTURE §4 "MIDI export").

## 3. Why it's built this way
- One event stream: drills never care what you played on (PLAN §1, ARCHITECTURE §2).
- MidiService knows nothing about React or Zustand; tests drive it with a fake `MIDIAccess`
  ([`src/test/fakeMidi.ts`](../../src/test/fakeMidi.ts)). See [DECISIONS: composition root](../DECISIONS.md).
- Octave is never ambiguous: MIDI note numbers are absolute (60 = C4), so no calibration is needed (PLAN §5).

## 4. Tools
- **Web MIDI API**: `navigator.requestMIDIAccess`, `MIDIAccess.inputs`, `MIDIInput.onmidimessage`,
  `MIDIMessageEvent.data` (a `Uint8Array`) and `.timeStamp` (same clock as `performance.now()`). Needs a secure
  context (localhost counts). Chrome and Edge only; Safari has none, so the banner appears.
- Timers are injected (`Timers` in [`types.ts`](../../src/io/midi/types.ts)) so capture logic is tested with
  [`manualTimers`](../../src/test/manualTimers.ts) and no real waiting.

## 5. Changing it safely
- New MIDI message (e.g. mod wheel): add a case in `parseMidiMessage` and its test, then handle it in
  `MidiService.handleMidiMessage`.
- New capture behaviour: change `ChordCapture`/`SequenceCapture` and their tests first; they're pure.
- MIDI out: always send through `sendNote` / `sendSustain` (they track notes for `stopOutput`, and go through the
  private `send` that records messages for the echo filter). Never call `output.send` directly. Test with
  `FakeMidiOutput`, which records what was sent; `fakeLoopbackPort(id, name)` gives a matching output and input
  where sends come back in, like the IAC Driver (unit tests: `MidiService.test.ts` "loopback ports",
  `wiring.test.ts` "loopback MIDI port"; e2e: `test.use({ loopbackPort: true })` adds an "IAC Driver Bus 1" port in `tests/e2e/fixtures.ts`).
- Tests: `midiFile.test.ts` (reads files back with `src/test/readMidiFile.ts`), `takeRecorder.test.ts`,
  `midiMessage.test.ts`, `noteTracker.test.ts`, `chordCapture.test.ts`, `sequenceCapture.test.ts`,
  `MidiService.test.ts`, `qwerty*.test.ts`, and the app-level acceptance tests in `src/ui/App.test.tsx`.
- Pitfalls: always release notes on device loss/blur (stuck notes); never let two sources double-trigger a note.

## 6. Try it yourself
1. Make the sustain pedal also work from the computer keyboard: hold Space → `service.setSustain(true, 'qwerty')`.
2. In Settings, add a "sequence pause" number input that calls `midi.setSequenceGap(ms)` (add it to settingsStore
   and `applySettings` in `wiring.ts`).
3. Add a "Count-in" to the Sandbox recorder: play four clicks with `audio.playSteps` before recording starts, and
   start the take at the first click instead of the first note.
