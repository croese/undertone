# Testing

## 1. What it does
Proves the app works without hardware or speakers: 400+ unit and component tests in a simulated DOM, with
coverage gates (engine ≥ 90%, overall ≥ 70%), plus a few Playwright end-to-end tests in real Chromium (M2).

## 2. How it works
- **Vitest** runs `src/**/*.test.{ts,tsx}` in **jsdom** (a simulated DOM), configured in
  [`vite.config.ts`](../../vite.config.ts) (`test` block). Setup: [`src/test/setup.ts`](../../src/test/setup.ts)
  adds DOM matchers (`toBeInTheDocument`) and an in-memory IndexedDB.
- **Fakes instead of hardware:**
  - [`fakeMidi.ts`](../../src/test/fakeMidi.ts): a fake `MIDIAccess` / `MIDIInput`. `access.plug(input)`,
    `input.noteOn(60)`. The same fake will be injected into the page for Playwright.
  - [`manualTimers.ts`](../../src/test/manualTimers.ts): time only moves on `advance(ms)`, so hold-mode capture is
    tested exactly.
  - AudioService takes a `loadTone` function; tests pass a fake Tone module.
  - [`fakeStaffRenderer.ts`](../../src/test/fakeStaffRenderer.ts): VexFlow needs real font metrics, which jsdom
    doesn't have, so `setup.ts` mocks `loadStaffRenderer` with a fake that draws an empty `<svg>` and reports a fixed
    layout (middle line at y = 50, columns at x = 100, 160 …). Click-to-enter tests use those coordinates. Real
    drawing is checked in a browser (and by Playwright from M2). A test can still import `renderStaff` directly
    and draw real VexFlow into jsdom: x positions are off without text metrics, but heights come from the staff
    lines, so vertical layout (where beams go) can be checked
    ([`renderStaff.test.ts`](../../src/ui/components/Staff/renderStaff.test.ts)).
- **Book fixtures** ([`tests/fixtures/book/`](../../tests/fixtures/book/)): answers from the book's practice
  exercises, run by [`src/engine/book.test.ts`](../../src/engine/book.test.ts). See [engine.md](engine.md).
- **App-level tests** ([`src/ui/App.test.tsx`](../../src/ui/App.test.tsx)) render the real router with
  [`renderApp`](../../src/test/renderApp.tsx) and test the M0 acceptance criteria: a fake KeyStep lights the
  keyboard; mouse and computer keyboard play without MIDI; latch builds and submits a chord.
  [`SandboxPage.test.tsx`](../../src/pages/SandboxPage.test.tsx) tests M1's: E♭–G–B♭ in B♭ shows "E♭ — IV", and
  g♯ minor spells D♯.
- **Drill tests:** generators are tested directly with hand-built questions (`interval.test.ts`);
  `drills.test.ts` generates 25 questions per tier and mode of every drill file (one test per drill, so each has
  its own time budget) and checks that the right answer is marked right ([`intervalAnswers.ts`](../../src/test/intervalAnswers.ts) computes it). Page tests mock
  `randomSeed` so they know which question comes up (`DrillPage.test.tsx`). SRS tests use fixed dates and helpers in
  [`srsFixtures.ts`](../../src/test/srsFixtures.ts).
- **End-to-end** (`npm run test:e2e`, [`tests/e2e/`](../../tests/e2e/), config in
  [`playwright.config.ts`](../../playwright.config.ts)): builds the app, serves it with `vite preview`, and drives
  Chromium. [`fixtures.ts`](../../tests/e2e/fixtures.ts) injects a fake Web MIDI device before the page loads
  (`page.addInitScript`), and the `midi` fixture plays it: `await midi.chord([60, 64])`. Covers: every page loads
  without console errors, the fake KeyStep names a chord, and the M2 acceptance (interval sessions in read, hear,
  play and write, then the review date and the Drills page).
  First time: `npx playwright install chromium`. `npx playwright test --ui` shows the browser step by step;
  `npx playwright show-report` opens the last report.
- **Tapping** (M5b): component tests ([`Tap.test.tsx`](../../src/ui/components/Tap/Tap.test.tsx)) stub
  `audio.playTimed` so it calls `onStart` straight away with `performance.now()` as the origin, tap on the fake
  MIDI service with exact times (`midi.press(60, 'onscreen', 100, origin + 2000)`), and move fake `setTimeout`s on
  to end the run. Grading itself is pure (`engine/tapTiming.test.ts`). In e2e
  ([`tapping.spec.ts`](../../tests/e2e/tapping.spec.ts)) the real audio clock runs, so the specs only check that
  taps are collected and graded, not how accurate Playwright's key presses are.
- **Coverage** (`npm test`): v8 coverage, thresholds in `vite.config.ts`. The HTML report is in `coverage/`
  (and uploaded by CI).

## 3. Why it's built this way
Injecting browser APIs (navigator, timers, Tone) at the constructor keeps services testable without global
mocks. Tests next to code make it obvious what's untested.

## 4. Tools
- **Vitest**: Jest-compatible API (`describe/it/expect`, `vi.fn`, `vi.spyOn`, `vi.useFakeTimers`, `vi.waitFor`).
  A **mock** (`vi.fn`) records calls; a **spy** wraps a real method and can replace its implementation.
- **Playwright**: drives a real browser. Locators (`page.getByRole('button', { name: 'Start' })`) wait for
  elements automatically; `expect(locator).toBeVisible()` retries until it passes or times out.
- **Testing Library**: query like a user (`getByRole('button', { name: 'Submit' })`), act with `user-event`.
- `vitest related <files>`: runs only tests that import the given files (used by the pre-commit hook).

## 5. Changing it safely
- Never lower thresholds or skip tests without asking the user (PLAN §10a).
- Reset stores in `beforeEach` when a test changes them.
- `npm run test:watch` while working; `npm run check` before committing.

## 6. Try it yourself
- Write a test that hold-mode capture submits a 4-note chord played as two quick pairs (use `manualTimers`).
