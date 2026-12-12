# Changelog

All notable changes to Undertone. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/) (pre-1.0: one minor version per milestone).

## [Unreleased]

## [0.1.0] - Milestone 0: scaffold and input/output

### Added

- App shell (Vite, React 19, TypeScript, React Router) with Home, Course, Sandbox and Settings pages, the
  Undertone logo, and light/dark themes.
- MIDI input via Web MIDI: device picker (remembered, with fallback to all devices), hot-plug, live input
  monitor, "press middle C" check, and a banner when MIDI is unavailable or blocked.
- Note handling shared by every input: held notes, sustain pedal (CC64), chord capture (on release / on
  hold), melody (sequence) capture.
- On-screen piano (88 keys, scrollable, multi-touch, glide) with latch mode for chords (for mouse and computer keys; MIDI keyboards play normally).
- Computer keyboard as piano (A–; and W–P rows, Z/X octave) with key labels.
- Audio: bundled Salamander Grand piano samples (CC BY 3.0) with a synth fallback. Sound starts on the
  first click or key press, and that first note plays (Tone.js is preloaded). With only a MIDI keyboard, the
  piano dock asks you to click once to turn sound on (browsers don't let MIDI start audio).
- Settings saved in IndexedDB.
- Quality gate: ESLint, Prettier, strict TypeScript, Vitest with coverage thresholds, husky + lint-staged +
  commitlint hooks, GitHub Actions CI, and a release workflow that publishes a zip for `v*` tags.
