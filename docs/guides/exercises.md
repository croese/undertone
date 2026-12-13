# Exercises: generators, drill JSON, sessions and spaced repetition

## 1. What it does
Drills ask questions in four modes (**read** a staff, **write** on a staff, **hear** a sound, **play** on a
keyboard), give specific feedback, run in sessions, and come back for review on a spaced-repetition schedule.
See [ARCHITECTURE §3 Exercises](../ARCHITECTURE.md#exercises-srcexercises) and
[§3 SRS](../ARCHITECTURE.md#srs-progress-and-mistakes-srcsrs-srcstate). Built in M2.

## 2. How it works

**Four layers, one direction:**
```
content/drills/*.json ──▶ exercises/ (pure) ──▶ ui/components/Drill/ (React) ──▶ srs/ + state/progressStore ──▶ IndexedDB
 drill data               generate · check · session     draw prompt, input, feedback    grade · schedule · save
```

**Generators** ([`src/exercises/generators/`](../../src/exercises/generators/)) are the code for one question type.
[`interval.ts`](../../src/exercises/generators/interval.ts) implements the `Generator` interface
([`framework/types.ts`](../../src/exercises/framework/types.ts)):
- `parse(params)`: validates the drill's params with a zod schema and fills defaults.
- `generate(rng, params, mode)` → a `Question`: `prompt` (text, optional staff, optional sounds), `input` (what to
  collect: `choice`, `staff` or `notes`) and `data` (the generator's own record, used by `check`).
- `check(question, answer)` → `{ correct, feedback, confusion? }`. Feedback says *why* ("E4–G♯4: E F G = 3 letter
  names → a 3rd; 4 half steps → major 3rd"), notates the answer, notates the user's notes with wrong ones marked,
  and gives the sound to play. A wrong answer also returns a **confusion** (`interval: M3 → m3`) for the mistake log.

Read and write check *spelling*; hear and play compare *sounds* (PLAN §5 strategy 1), then show the expected spelling.

**Drills are data** ([`src/content/drills/`](../../src/content/drills/)): a drill names a generator, the modes it
offers, shared `params` and a list of `tiers` (each tier's params override the shared ones key by key):
```json
{ "id": "intervals.seconds-thirds", "title": "Seconds and thirds", "chapter": 5, "section": "5.2", "order": 1,
  "generator": "interval", "modes": ["read", "write", "hear", "play"],
  "params": { "intervals": ["m2", "M2", "m3", "M3"] },
  "tiers": [ { "label": "Treble clef, going up", "params": { "clefs": ["treble"], "directions": ["up"] } },
             { "label": "Treble and bass, up and down", "params": { "clefs": ["treble", "bass"], "directions": ["up", "down"] } } ] }
```
[`framework/drill.ts`](../../src/exercises/framework/drill.ts) validates the file (zod), checks the generator
exists and offers those modes, and parses each tier's merged params, so a typo fails with the file name and the
problem. [`drills.ts`](../../src/exercises/drills.ts) loads every file with `import.meta.glob` and sorts them in
course order (book section, then `order`).

**Sessions** ([`framework/session.ts`](../../src/exercises/framework/session.ts)) are pure state: `startSession`,
`answerQuestion`, `nextQuestion`, `summarize`. Question *n* is generated from the session seed and *n*, so a
session replays exactly. After 4 right answers in a row the questions come from the next tier ("stretch"); 2 misses
step back down. [`useDrillSession`](../../src/ui/components/Drill/useDrillSession.ts) wraps this in React, times
answers and plays hear-mode sounds; [`DrillRunner`](../../src/ui/components/Drill/DrillRunner.tsx) picks the input
component for the question's kind: `ChoiceAnswer` (buttons, number keys), `StaffAnswer` (StaffEntry + Check/Enter)
or `PlayAnswer` (collects notes from MidiService `chord` events until it has enough).

**Spaced repetition** ([`src/srs/`](../../src/srs/)). One SRS item = drill × tier × mode (`intervals.perfect/0/hear`).
When a session ends, [`items.ts`](../../src/srs/items.ts) turns its accuracy into a rating (< 60% Again,
< 80% Hard, < 95% Good, else Easy), asks the scheduler for the next due date, and opens the next tier if the
session went well (≥ 85%). [`progressStore.recordSession`](../../src/state/progressStore.ts) saves the item, the
session, every attempt and every mistake in one IndexedDB transaction.
[`practice.ts`](../../src/srs/practice.ts) builds **Review due** (every due item, most overdue first) and
**Practice today** (blocks of 8 questions: about 70% due reviews, the rest new material in course order, rotating
modes).

One play-mode answer, end to end: KeyStep → MidiService `chord` event → `PlayAnswer` collects 2 notes →
`answerQuestion` → `intervalGenerator.check` → `FeedbackPanel` → … last question → `recordSession` → FSRS →
`srsItems` row with the next due date → Home shows "Next review in 3 days".

## 3. Why it's built this way
- Questions are data, not React ([DECISIONS: M2](../DECISIONS.md)): generators and checking are tested without a
  DOM, and a drill file can only reach pure code.
- Items per mode, so reading and hearing are scheduled separately (DECISIONS: M2).
- A whole session is one FSRS review (not each question): FSRS is built for "did you remember this?", and one
  question is too noisy a signal. That's also why FSRS's minute-scale learning steps are off.

## 4. Tools
- **zod** validates unknown JSON against a schema: `schema.safeParse(raw)` → `{ success, data | error }`;
  `.default()` fills missing fields; `z.prettifyError` gives readable messages.
- **FSRS / ts-fsrs**: each item has a *stability* (days until the chance of remembering falls to 90%) and a
  *difficulty*. A rating updates both; the next interval is when recall is predicted to drop to 90%. Good on a new
  item → 3 days, then 14, 57… Again → back soon. `srs/scheduler.ts` is the only file that imports ts-fsrs.
- **Seeded RNG** ([`rng.ts`](../../src/exercises/framework/rng.ts), mulberry32): the same seed gives the same
  questions, which makes tests and bug reports reproducible.

## 5. Changing it safely
- **New drill with an existing generator:** add a JSON file in `src/content/drills/`. `drills.test.ts` loads it and
  answers 25 generated questions per tier and mode correctly, so a bad file fails CI. Never rename a shipped drill
  `id`: progress is stored against it.
- **New question type:** write a generator in `generators/` (params schema, generate, check with specific
  feedback), register it in [`registry.ts`](../../src/exercises/registry.ts), add tests like `interval.test.ts`.
  If it needs a new answer kind, add it to `AnswerSpec`/`Answer` and an input component in `DrillRunner`.
- **Grading and unlocking** live in `srs/items.ts` (tested in `items.test.ts`); Practice today's mix in
  `srs/practice.ts` (`practice.test.ts`).
- Pitfall: a generator must produce at least one question for every combination of params it allows, or it throws
  "No notes fit". `drills.test.ts` catches this for the built-in drills.

## 6. Try it yourself
- Add a drill "Thirds only, bass clef" (`intervals.thirds-bass`) with one tier. Run `npm test`, then find it on
  the Drills page.
- Make hear mode also accept a played answer: in `interval.ts`, return `{ kind: 'notes', count: 2 }` for hear mode
  and extend `checkNotes` so it compares the played interval's size rather than the exact notes.
