# State (Zustand) and data flow

## 1. What it does
Holds app state outside React so fast MIDI updates re-render only what changes. See
[ARCHITECTURE §3 App state](../ARCHITECTURE.md#app-state-srcstate--zustand). Code: [`src/state/`](../../src/state/),
wiring in [`src/app/wiring.ts`](../../src/app/wiring.ts).

## 2. How it works
- [`inputStore`](../../src/state/inputStore.ts): live, not persisted: MIDI status, devices, held/sounding/latched,
  sustain, latch, the computer-keyboard octave, audio status, the last 40 events, the last chord and sequence.
- [`settingsStore`](../../src/state/settingsStore.ts): persisted user settings (see [storage.md](storage.md)). M5b
  adds `tapLatencyMs` (`null` until calibrated), read directly by the tapping components (no service needs it). M9a
  adds `jazzNamer`, the Live Namer's "Jazz chords" switch, read by the Sandbox.
- **Only `wiring.ts` writes `inputStore`.** It subscribes to MidiService (`onStateChange` for snapshots,
  `subscribe` for events) and AudioService, and subscribes to `settingsStore` to push changes into the services.
- Components **read** with selectors and **act** through services:
  ```ts
  const sounding = useInputStore((s) => s.sounding);   // re-renders only when `sounding` changes
  const { midi } = useServices();                       // actions: midi.press(60, 'onscreen')
  ```

Data flow, one key press: `KeyStep → MidiService → wiring → inputStore.patch({held, sounding}) → PianoKeyboard`.

[`keyStore`](../../src/state/keyStore.ts) (M1 review) holds the key in use: `chosen` (set by the Sandbox's key
selector) and `detected` (written by `wiring.ts`, which feeds every note-on to a `KeyTracker`). Read it with the
`selectCurrentKey` selector. It became a store when a second component needed it: the dock spells "Playing:"
with the same key as the Live Namer.

[`progressStore`](../../src/state/progressStore.ts) (M2) holds the SRS items in memory (a `Map` by item id),
loaded from IndexedDB at startup by `wiring.ts`. It isn't a `persist` store: the IndexedDB tables are the source
of truth, and `recordSession(state)` grades a finished session, saves it and replaces the map (a new `Map`, so
selectors see the change). Home, the Drills page and Practice read `items`; the drill session itself is component
state (see [exercises.md](exercises.md)).

**Not everything is a store.** StaffEntry's notes and undo history are component state (`useReducer`): nothing
else needs them, and they don't need saving.

## 3. Why it's built this way
- Zustand over React context: a context update re-renders every consumer; a store with selectors re-renders only
  components whose selected slice changed (PLAN §2).
- Services don't import stores ([DECISIONS](../DECISIONS.md): composition root), so they're testable alone and
  the flow is in one file.

## 4. Tools
- **Selector**: `useStore(fn)` subscribes the component to `fn(state)` and re-renders when the result changes
  (`Object.is`). Returning a new object every time would re-render on every change, so for several fields use
  `useShallow`, which compares the object's fields one level deep (see `KeyboardDock.tsx`).
- `store.getState()` / `store.subscribe(listener)` work outside React (used in `wiring.ts`).

## 5. Changing it safely
- New live value: add it to `InputState`, set it in `wiring.ts`, select it in the component.
- New setting: see [storage.md](storage.md).
- Tests: `inputStore.test.ts`, `wiring.test.ts`, `progressStore.test.ts`, `App.test.tsx`. Tests reset stores in
  `beforeEach` (`useProgressStore.setState({ loaded: true, items: new Map(), scheduler: … })`).

## 6. Try it yourself
- Add a "notes played this session" counter: increment it in `wiring.ts` on `noteOn`, show it on the Sandbox page.
