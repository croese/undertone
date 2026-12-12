# Audio

## 1. What it does
Plays notes: your own input (if "Play sound for my keyboard" is on) and, from M2 on, prompts and answers.
See [ARCHITECTURE §3 IO](../ARCHITECTURE.md#io-srcio). Code: [`src/io/audio/AudioService.ts`](../../src/io/audio/AudioService.ts).

## 2. How it works
1. **Unlock.** Browsers keep the `AudioContext` suspended until a user gesture (autoplay policy).
   [`installUnlockOnFirstGesture`](../../src/io/audio/AudioService.ts) listens (capture phase) for the first
   `pointerdown`/`keydown` anywhere and calls `audio.unlock()`. That's why the very first key press may be silent.
2. `unlock()` lazy-imports Tone.js (a separate chunk), calls `Tone.start()`, creates a `PolySynth` (instant
   fallback) and a `Sampler` that starts downloading the 30 piano samples from `public/samples/piano/`.
3. Until the sampler's `onload`, notes play on the synth; afterwards on the piano. `noteOff` releases on both,
   so a note started on the synth still stops.
4. The `Sampler` maps each played note to the nearest sample and repitches it. Samples every minor third means
   at most ±1.5 semitones of stretch, which is inaudible for piano.
5. If Tone.js can't start, status becomes `unavailable` and nothing throws; a later click retries.

Status (`locked → loading → sampler | synth-fallback | unavailable`) is mirrored into `inputStore.audioStatus`
and shown in Settings → Sound.

## 3. Why it's built this way
- Lazy import keeps ~340 KB of Tone.js out of the first load and lets tests inject a fake Tone.
- Bundled samples instead of a CDN, so the app works offline and in the release zip
  ([DECISIONS](../DECISIONS.md): samples).

## 4. Tools
- **Tone.js**: a scheduling and synthesis layer over the Web Audio API. `Tone.Sampler` (multi-sample
  instrument), `Tone.PolySynth` (polyphonic synth), `Tone.Frequency(60, 'midi').toNote()` → `"C4"`.
  `triggerAttack(note, time, velocity 0–1)` / `triggerRelease(note)`.
- **Web Audio autoplay rule**: `AudioContext.resume()` only works inside a user-gesture handler.

## 5. Changing it safely
- Planned: MIDI output (M3) routes the same calls to a MIDI port; add it inside AudioService so callers don't change.
- Tests: [`AudioService.test.ts`](../../src/io/audio/AudioService.test.ts) uses a fake Tone module; real sound is
  checked by hand (Settings → Play test chord).
- Pitfall: anything that plays before unlock is dropped silently. Call `await audio.unlock()` from click handlers
  that must make sound.

## 6. Try it yourself
- Add a volume setting: create a `Tone.Volume` node, route sampler and synth through it, and expose `setVolume(db)`.
