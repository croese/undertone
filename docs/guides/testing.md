# Testing

## 1. What it does
Proves the app works without a browser, hardware or speakers: 100+ unit and component tests, plus coverage
gates (engine ≥ 90%, overall ≥ 70%). Playwright e2e tests arrive in M2.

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
    drawing is checked in a browser (and by Playwright from M2).
- **Book fixtures** ([`tests/fixtures/book/`](../../tests/fixtures/book/)): answers from the book's practice
  exercises, run by [`src/engine/book.test.ts`](../../src/engine/book.test.ts). See [engine.md](engine.md).
- **App-level tests** ([`src/ui/App.test.tsx`](../../src/ui/App.test.tsx)) render the real router with
  [`renderApp`](../../src/test/renderApp.tsx) and test the M0 acceptance criteria: a fake KeyStep lights the
  keyboard; mouse and computer keyboard play without MIDI; latch builds and submits a chord.
  [`SandboxPage.test.tsx`](../../src/pages/SandboxPage.test.tsx) tests M1's: E♭–G–B♭ in B♭ shows "E♭ — IV", and
  g♯ minor spells D♯.
- **Coverage** (`npm test`): v8 coverage, thresholds in `vite.config.ts`. The HTML report is in `coverage/`
  (and uploaded by CI).

## 3. Why it's built this way
Injecting browser APIs (navigator, timers, Tone) at the constructor keeps services testable without global
mocks. Tests next to code make it obvious what's untested.

## 4. Tools
- **Vitest**: Jest-compatible API (`describe/it/expect`, `vi.fn`, `vi.spyOn`, `vi.useFakeTimers`, `vi.waitFor`).
  A **mock** (`vi.fn`) records calls; a **spy** wraps a real method and can replace its implementation.
- **Testing Library**: query like a user (`getByRole('button', { name: 'Submit' })`), act with `user-event`.
- `vitest related <files>`: runs only tests that import the given files (used by the pre-commit hook).

## 5. Changing it safely
- Never lower thresholds or skip tests without asking the user (PLAN §10a).
- Reset stores in `beforeEach` when a test changes them.
- `npm run test:watch` while working; `npm run check` before committing.

## 6. Try it yourself
- Write a test that hold-mode capture submits a 4-note chord played as two quick pairs (use `manualTimers`).
