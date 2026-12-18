# Audio

## 1. What it does
Plays notes: your own input (if "Play sound for my keyboard" is on) and, from M2 on, prompts and answers.
See [ARCHITECTURE §3 IO](../ARCHITECTURE.md#io-srcio). Code: [`src/io/audio/AudioService.ts`](../../src/io/audio/AudioService.ts).

## 2. How it works
1. **Preload.** Right after the first render (when the browser is idle;
   [`preloadAudioWhenIdle`](../../src/app/wiring.ts)), `audio.preload()` downloads the Tone.js module (a separate
   chunk) and creates the `Sampler` and the fallback `PolySynth`, so the 30 piano samples download and decode
   straight away. None of this starts audio (decoding works on a suspended `AudioContext`), so no gesture is
   needed. Note that importing Tone.js creates its `AudioContext` immediately, in the suspended state.
2. **Unlock.** Browsers keep the `AudioContext` suspended until a user gesture (autoplay policy).
   [`installUnlockOnFirstGesture`](../../src/io/audio/AudioService.ts) listens in the capture phase (before the
   piano's own handlers) for `pointerdown`/`keydown` anywhere and calls `audio.unlock()`. It stays installed until
   audio has actually started, so a failed attempt is retried on the next click.
3. `unlock()` is deliberately not `async`: with Tone.js already preloaded it calls `Tone.start()` synchronously,
   still inside the gesture handler. (If the preload hasn't finished, it waits for the import first.)
4. **The first note isn't lost, and it's piano.** `noteOn` queues the note while nothing can play it yet: audio
   not started, or samples still loading. `noteOff` removes it from the queue. As soon as audio is running and the
   samples are in, queued notes that are still held start, on the piano. The synth is only used if the samples
   fail, or are still loading `SAMPLE_WAIT_MS` (1 s) after audio started. An instant synth note followed by piano
   notes sounds like a wrong note, which is why waiting briefly is better. So the click or key press that unlocks
   audio sounds, and a note released while waiting doesn't play late.
5. **MIDI can't unlock audio.** A MIDI message isn't a user gesture. If a MIDI note arrives while audio is locked
   (and "Play sound for my keyboard" is on), `wiring.ts` sets `inputStore.soundBlocked`, and the
   [`SoundPrompt`](../../src/ui/components/SoundPrompt/SoundPrompt.tsx) in the piano dock says "Sound is off: click
   anywhere (or press any key) to turn it on", with a button. It disappears once audio starts.
6. `noteOff` releases on both voices, so a note started on the synth (slow-load fallback) still stops after the
   sampler loads.
7. **No lookAhead for live notes.** Tone.js schedules anything without an explicit time at "now + lookAhead"
   (0.1 s by default, so sequenced events stay steady). For live playing that's audible lag: with a MIDI keyboard
   you hear the key's mechanical click, then the note. `noteOn`/`noteOff` pass `Tone.immediate()` instead.
   Scheduled playback (the M5 metronome) should keep using the lookAhead.
8. **Drill sounds** (M2; per-step lengths and rests in M3): `playSteps([[64], [68]])` plays steps one after another, each a chord (a melodic
   interval is two one-note steps, a harmonic one a single two-note step). Starting new steps stops the previous
   ones, so pressing "Play again" twice doesn't overlap. Hear-mode questions play automatically only once audio is
   running; before that the "Play again" button (a gesture) starts it.
7. The `Sampler` maps each played note to the nearest sample and repitches it. Samples every minor third means
   at most ±1.5 semitones of stretch, which is inaudible for piano.
8. If Tone.js can't start, status becomes `unavailable` and nothing throws; a later click retries.

9. **Playback route** (M3b). `playChord` and `playSteps` (the app's own playback: questions, answers, widgets)
   go through `playbackOn`/`playbackOff`, which send to the built-in piano, a `NoteSink`, or both, as set by
   `setPlaybackRoute`. The sink is MIDI out: [`wiring.ts`](../../src/app/wiring.ts) builds it from Settings
   (`playbackRoute`: output, channel, built-in / MIDI / both) and rebuilds it when the output is plugged in or out,
   falling back to the built-in piano when it isn't connected. Live notes (`noteOn`/`noteOff`, the "play sound
   for my keyboard" echo) stay on the built-in piano; sending your playing to MIDI out is a separate setting
   (`midiEchoInput`) wired straight to `MidiService.sendNote`. A MIDI sink needs no unlocked audio, so with MIDI
   out drill questions play automatically from the start (`inputStore.playbackToMidi`).

Status (`locked → loading → sampler | synth-fallback | unavailable`) is mirrored into `inputStore.audioStatus`
and shown in Settings → Sound.

**When does a rhythm start, on the performance clock?** (M5b) Tapping drills compare tap timestamps
(`performance.now()` ms) with the rhythm, which is scheduled on the *audio* clock. `playTimed(notes, clicks,
{ onStart })` calls `onStart(originMs)` once booked: `toPerformanceMs` converts the audio time of time 0 using
`AudioContext.getOutputTimestamp()`, which pairs the sample leaving the speakers with its performance time, so the
output latency the browser knows about is included. Without it (or before audio flows) it falls back to the current
time plus `outputLatency`. Latency the browser can't see is left to tap calibration
([MIDI and input guide](midi-and-input.md)).

**Following playback** (M8b). The phrase diagrams, pop sketches and form drills show where the music is.
[`usePlayback`](../../src/ui/components/Timeline/usePlayback.ts) plays with `playTimed` and keeps `onStart`'s
time; `play(notes, { from, to })` plays only a window (`clip`, notes held into it not struck again) and keeps the
origin as if the whole piece had started `from` seconds earlier. `usePlayhead` then reads the beat with
`beatAt` once an animation frame. Nothing is booked per span, so the picture follows the audio clock and can't
drift; MIDI out gets the same `onStart`. In drills, `useDrillSession` keeps the canceller `playTimed` and
`playSteps` return: Next (and leaving) stops the sound and clears `playing`, and an `onStart` from a sound
already stopped is ignored, so a new question's timeline never follows the old one. A timeline's `nowRows` names
more than one row in "Now playing" (elided phrases, both while they overlap).

**Drums and the lead** (M8c). A timed note may say its `voice`: `drums` notes are General MIDI drum numbers,
played by a kit built from Tone.js synths ([`drums.ts`](../../src/io/audio/drums.ts): a membrane synth kick, white
noise snare, pink noise side stick, metal synth hi-hat, a short sine clave); `lead` notes go to a sawtooth
PolySynth (the contrast drill's timbre change). Both are built with Tone, so they work before the samples load.
The lead always plays here, whatever the route: it isn't sent to MIDI out.
A timed note may also carry a `velocity` (the contrast drill's dynamics). On the MIDI-out route, drums go on
channel 10 (`noteOn(midi, velocity, channel)`; the sink sends `channel ?? the chosen one`), with a fixed 100 ms
note-off.

## 3. Why it's built this way
- Lazy import keeps ~340 KB of Tone.js out of the first load and lets tests inject a fake Tone. Preloading it
  when idle gets the best of both: a fast first render, and `Tone.start()` inside the gesture. Chrome allows
  `resume()` for a few seconds after a gesture (transient activation), but other browsers are stricter, so
  calling it synchronously is the safe choice ([DECISIONS](../DECISIONS.md): audio unlocking).
- Bundled samples instead of a CDN, so the app works offline and in the release zip
  ([DECISIONS](../DECISIONS.md): samples).

## 4. Tools
- **Tone.js**: a scheduling and synthesis layer over the Web Audio API. `Tone.Sampler` (multi-sample
  instrument), `Tone.PolySynth` (polyphonic synth), `Tone.Frequency(60, 'midi').toNote()` → `"C4"`.
  `triggerAttack(note, time, velocity 0–1)` / `triggerRelease(note)`.
- **Web Audio autoplay rule**: `AudioContext.resume()` only works inside a user-gesture handler (click, tap,
  key press), not from a MIDI message, timer or network callback.

## 5. Changing it safely
- New playback should call `playChord`/`playSteps` (or a new method using `playbackOn`/`playbackOff`), never
  `noteOn`, so it follows the MIDI-out route. Changing the route ends what the old route was playing.
- Tests: [`AudioService.test.ts`](../../src/io/audio/AudioService.test.ts) uses a fake Tone module
  ([`src/test/fakeTone.ts`](../../src/test/fakeTone.ts)). It checks that `Tone.start()` is called synchronously
  after preload, that held notes play once ready, and that failures retry. Real sound is checked by hand
  (Settings → Play test chord).
- Pitfalls: notes played before unlock are only *queued while held*. A one-shot prompt played from a timer
  (e.g. a drill's "listen" sound in M2) is lost if audio is locked, so start drills from a click and call
  `await audio.unlock()` there. Never put an `await` before `Tone.start()` in the unlock path.

## 6. Try it yourself
- Add a volume setting: create a `Tone.Volume` node, route sampler and synth through it, and expose `setVolume(db)`.
