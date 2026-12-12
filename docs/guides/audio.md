# Audio

## 1. What it does
Plays notes: your own input (if "Play sound for my keyboard" is on) and, from M2 on, prompts and answers.
See [ARCHITECTURE §3 IO](../ARCHITECTURE.md#io-srcio). Code: [`src/io/audio/AudioService.ts`](../../src/io/audio/AudioService.ts).

## 2. How it works
1. **Preload.** Right after the first render (when the browser is idle;
   [`preloadAudioWhenIdle`](../../src/app/wiring.ts)), `audio.preload()` downloads the Tone.js module (a separate
   chunk). It does *not* start audio, so no gesture is needed.
2. **Unlock.** Browsers keep the `AudioContext` suspended until a user gesture (autoplay policy).
   [`installUnlockOnFirstGesture`](../../src/io/audio/AudioService.ts) listens in the capture phase (before the
   piano's own handlers) for `pointerdown`/`keydown` anywhere and calls `audio.unlock()`. It stays installed until
   audio has actually started, so a failed attempt is retried on the next click.
3. `unlock()` is deliberately not `async`: with Tone.js already preloaded it calls `Tone.start()` synchronously,
   still inside the gesture handler. (If the preload hasn't finished, it waits for the import first.) Once the
   context is running it creates a `PolySynth` (instant fallback) and a `Sampler` that starts downloading the 30
   piano samples from `public/samples/piano/`.
4. **The first note isn't lost.** `noteOn` before audio is ready queues the note; `noteOff` removes it. When
   audio becomes ready, queued notes that are still held start playing. So the click that unlocks audio on a
   piano key sounds, and a released note doesn't play late.
5. **MIDI can't unlock audio.** A MIDI message isn't a user gesture. If a MIDI note arrives while audio is locked
   (and "Play sound for my keyboard" is on), `wiring.ts` sets `inputStore.soundBlocked`, and the
   [`SoundPrompt`](../../src/ui/components/SoundPrompt/SoundPrompt.tsx) in the piano dock says "Sound is off: click
   anywhere (or press any key) to turn it on", with a button. It disappears once audio starts.
6. Until the sampler's `onload`, notes play on the synth; afterwards on the piano. `noteOff` releases on both,
   so a note started on the synth still stops.
7. The `Sampler` maps each played note to the nearest sample and repitches it. Samples every minor third means
   at most ±1.5 semitones of stretch, which is inaudible for piano.
8. If Tone.js can't start, status becomes `unavailable` and nothing throws; a later click retries.

Status (`locked → loading → sampler | synth-fallback | unavailable`) is mirrored into `inputStore.audioStatus`
and shown in Settings → Sound.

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
- Planned: MIDI output (M3) routes the same calls to a MIDI port; add it inside AudioService so callers don't change.
- Tests: [`AudioService.test.ts`](../../src/io/audio/AudioService.test.ts) uses a fake Tone module
  ([`src/test/fakeTone.ts`](../../src/test/fakeTone.ts)). It checks that `Tone.start()` is called synchronously
  after preload, that held notes play once ready, and that failures retry. Real sound is checked by hand
  (Settings → Play test chord).
- Pitfalls: notes played before unlock are only *queued while held*. A one-shot prompt played from a timer
  (e.g. a drill's "listen" sound in M2) is lost if audio is locked, so start drills from a click and call
  `await audio.unlock()` there. Never put an `await` before `Tone.start()` in the unlock path.

## 6. Try it yourself
- Add a volume setting: create a `Tone.Volume` node, route sampler and synth through it, and expose `setVolume(db)`.
