# Lessons and the course map

## 1. What it does
The **lessons layer** (PLAN §1, M4): one short lesson per book section, each with the core idea, an optional
deeper dive, interactive examples and a widget, a five-question **try-it** drill, the drills to practise next, and
further reading. A lesson covers everything in its book section, so reading the book is optional: its link is
the first item under Further reading, not a prerequisite above the lesson. Keep it that way when writing a lesson:
check the book section's points are all in it. The **course map** (`/course`) lists the book's chapters with each lesson's status and each
drill's mastery. See ARCHITECTURE §3 "Content" and "UI".

## 2. How it works
**Curriculum as data.** [`curriculum.ts`](../../src/content/curriculum.ts) lists the 35 chapters and every
written lesson: id, book sections, one-line summary, further-reading topic, and the try-it (`drill`, `mode`,
`tier`, 5 questions). Lesson text lives elsewhere, so the course map can show every lesson without loading any.
A drill belongs to the lesson whose `sections` include the drill's `section` (the book section in its JSON).

**Standing alone.** A lesson must teach its idea without the book or any link: the idea, why it works, steps to follow, and an
example to play. Don't write "the book" in lesson text: for a real piece, say what to listen for. `curriculum.test.ts` checks this.
An *Open Music Theory* page linked in a footnote must also be in `reading.ts`, with the same URL; the same test checks that.

**Extras** (M10). A lesson the book doesn't have has `sections: []`. It owns the drills whose `section` is just its chapter's
number ("9"), and pages mark it as an extra. A chapter can have one.

**MDX.** A lesson's text is `src/content/lessons/chNN/<lesson id>.mdx`: Markdown plus JSX. At build time
`@mdx-js/rollup` (in [`vite.config.ts`](../../vite.config.ts), `enforce: 'pre'` so it runs before the React
plugin) compiles each file into a React component; `remark-gfm` adds tables and footnotes. Lessons don't
import anything: the lesson page renders `<Text components={LESSON_COMPONENTS} />`, and MDX looks up each
capitalised tag (`<Example>`, `<ScaleBuilder>`) in that map
([`lessonComponents.ts`](../../src/ui/components/Lesson/lessonComponents.ts)).

**Loading.** [`lessonContent.ts`](../../src/content/lessonContent.ts) uses `import.meta.glob('./lessons/*/*.mdx')`
without `eager`, so Vite makes one small chunk per lesson. `loadLesson(lesson)` starts the import once and
returns the same promise every time; [`LessonPage`](../../src/pages/LessonPage.tsx) hands it to React's
`use()` inside `<Suspense>`, which shows "Loading the lesson…" until it resolves.

**Writing examples.** `<Example notes="C4 D4 E4" steps="W|W" caption="…" />`: columns separated by spaces, notes
sounding together joined with `+` ("C4+E4+G4" is a chord), labels separated by `|`. `labels` go under notes,
`steps` between neighbours. `keySig="D-major"` adds a key signature, `clef="bass"` (or `alto`, `tenor`,
`grand`) changes the clef. `<Keys highlight="C4 E4" />` shows a small piano. Four-part examples in the harmony lessons
(ch. 9 and 16–23) must pass [`lessonVoiceLeading.test.ts`](../../src/content/lessonVoiceLeading.test.ts) (no
parallel 5ths or octaves, no augmented 2nds); the easiest way to get one right is to voice it with the engine
(`voiceAnalysed` on a parsed progression, as the M6b widgets do) and copy the notes. Every four-part example must
also pass the voice-leading checker with no errors (M7; warnings are allowed), except the pop planing lessons. A
modulating example writes its labels with key names, and a pivot with `=`:
`labels="C: I|vi=G: ii|V⁷|I"` stacks "vi" over "G: ii". In ch. 22–23 the test parses the labels as a progression
and checks them against the notes: the chord, the bass (`vi⁶=G: ii⁶`, and `vii°⁶₅=E♭: vii°⁷` for an enharmonic
pivot whose bass is a different member in each key) and that the 7th of V⁷ falls by step into I.

**Four-part examples (ch. 26–27, M7).** `<Example satb …>` draws each column as a chorale: its notes are bass,
tenor, alto, soprano in that order (not sorted, so a crossing can be shown), on a grand staff. `wrong="2S 3S"`
marks notes as mistakes (chord number and voice letter). Every `satb` example needs `keySig` and a numeral per
chord in `labels`; the lesson test reads them as a progression, checks the notes spell them, that an unmarked
example has no checker errors and that each marked note is part of an error. `<PartWriting keySig="C-major"
notes="…" rules="triads" caption="…" />` puts the live checker in a lesson, optionally starting from a
progression to fix; `rules="triads"` leaves out the seventh-chord rules (chapter 26).

**Non-chord tones (ch. 28, M7b).** In a four-part example a note may carry an NCT in parentheses: `E4(F4)` is E4
then F4 on the "and", `(F4)E4` is F4 on the beat resolving to E4 (`notesText.ts`). The lesson test checks examples
with their NCTs. `<PartWriting ncts …>` offers the NCT menu for the selected note.

**Counterpoint (ch. 30, M7c).** `<Counterpoint cf="fux-d" species={2} below notes="…" caption="…" />` puts the
counterpoint checker in a lesson with a cantus firmus from `content/cantusFirmi.ts`, starting from `notes` (one
per slot of the species' rhythm, or `-` for a blank). Mark a line with a mistake to fix `fix`: the lesson test
(`lessonCounterpoint.test.ts`) expects exactly one error in it, and none at all (not even a warning) in any other.
`species={5}` shows a florid line, unchecked: each note with its value after a slash and `~` for a tie
(`notes="D5/h A4/h C5/q B4/q A4/h …"`); the test checks its bars add up and its downbeats are consonant.

**Invention and fugue (ch. 30.7–30.8, M7d).** `<InventionExposition theme="d-minor" />` is the exposition
widget (themes from `content/fugueThemes.ts`). `<FugueAnswer subject="g-major" real caption="…" />` shows a
subject and its answer with the changed notes marked; `real` adds the real answer underneath. A short subject can
be given inline: `notes="r/8 C5/16 B4/16 C5/8 G4/8 A♭4/8" keyName="c minor"`. `quiz` shows the subject alone,
with a "Show the answer" button that brings in the answer, its explanation and the caption (lesson 30.8's
"Your turn").

**Non-chord tones and motives (ch. 10–11, M8a).** `<MelodyExample keyName="C major" melody="E5/q D5/q C5/h"
harmony="I/h V/q I/q" nct caption="…" />` writes a melody (text as in `parseMelody`) over chords (`parseHarmony`),
the bass and numerals under it. `nct` labels each NCT above the melody and lists why (`describeReading`); the
lesson test (`lessonMelody.test.ts`) checks every example fills its chords and, with `nct`, has no unexplained note. `labels={{ 0: 'a', 4: 'a′' }}` writes
letters over notes instead (phrases and motives); `marks` marks notes; `quiz` hides the labels and the list
behind "Show the analysis". `<MotiveTransformer />` picks a motive from `content/motives.ts` and an alteration and
shows both on one clef, played and explained; give a motive inline with `notes`, `keyName` and `name` (it comes
first) and choose the starting alteration with `alteration`.

**Phrases and pop forms (ch. 12–13, M8b).** `<PhraseDiagram keyName="C major" phrases="step-down/hc-plain
step-down/pac-passing" caption="…" />` writes phrases from `content/phrases.ts` (melody, bass, numerals, phrase
labels and cadences) with a timeline under it: ▶ plays the piece and the timeline follows, the sounding phrase
marked; a phrase on the timeline plays just that phrase. `elide` overlaps the phrases; `quiz` hides the form and
cadences behind a button. One phrase gets the cadence explained, more the form. `<PopSketch form="aaba" />` (or
`sketch="…"` for a set one) shows a pop sketch as a lead sheet and a chord chart, playing chords, bass and melody;
click a section to hear it alone. [`lessonForms.test.ts`](../../src/content/lessonForms.test.ts) builds every one
in the lessons and checks it has no faults and makes one of the book's forms (a sketch, the form it names).

**Accompaniments and contrast (ch. 14–15, M8c).** `<PatternPlayer pattern="alberti" progression="plain"
keyName="G major" caption="…" />` shows one pattern on the staff and the step grid, with its chords' timeline, and
plays it; `quiz` hides the name and the notation until asked. With `patterns="quarters eighths oneTwoAnd"` it's
the pattern player: buttons for those patterns and the progressions (`content/textureProgressions.ts`), a tempo
slider and a mute button per part. Its staff takes two bars a line, or one when two don't fit, drawn smaller when even one doesn't (`fitBars`).
`<ContrastExample tune="evening-a" keyName="F major" sections="A: ; B: minor,
loud" />` plays sections of an M8b tune, each starting from the one before with the settings named (`soft`,
`staccato`, `thin`, `high`, `synth`, `eighths`, `minor`…); the table marks what changed; `quiz` hides it.
[`lessonTextures.test.ts`](../../src/content/lessonTextures.test.ts) builds every one in the lessons, and checks
that each section changes something and that a caption counting the changes ("Two things change") is right.

**Forms (ch. 24–25, M8d).** `<FormPiece piece="rounded-binary" keyName="F major" caption="…" />` plays an
original piece from `content/forms.ts` with its timeline (repeats played; click a section to hear it), the score
for a small form (`staff` to override; it fits its box, `fitBars`) and why it's the form it is; `quiz` hides the
analysis until "Show the form": a small form is written out as played with its phrases numbered (no sections or
repeat signs), a large one numbers its large sections. `numbered="sections"` numbers a small form's sections, as
written with repeat signs, for a quiz about its halves once the lesson has said it's binary or ternary; a quiz
numbered by phrases mustn't mention sections in its caption (`lessonForms.test.ts` checks). The pieces pass in C, G, F, D, B♭, E♭ and A major (tested).
`<WorkTimeline work="mozart-k310-i" />` draws a named work's sections, themes and keys bar by bar, with a table,
the source of the bar numbers and an IMSLP link; it has no sound. `lessonForms.test.ts` checks every `FormPiece`
builds without problems in its key and every `WorkTimeline`'s spans are in order.

**Jazz (ch. 31, M9a).** `<JazzChords symbols="C7|C9|C9(13)" caption="…" />` stacks each symbol's notes on a staff.
`<JazzChordExplorer start="C9" families="dominant|major" />` lets the reader type or choose a symbol (`families`:
ids in `JAZZ_FAMILIES`; default all). `<JazzVoicings progression="ii-V-I" voicing="guide" keySig="F-major" />` voices
a progression (`guide`, `spread`, `close`). `<ChordNamer jazz />` names jazz chords.
[`lessonJazz.test.ts`](../../src/content/lessonJazz.test.ts) checks that symbols are in the course's style and that the
worked examples are what the engine makes of them.

**Jazz scales and ch. 32 (M9b).** `<JazzScales types="blues|bebopMajor" tonic="C" />` (ids in `SCALE_TYPES`),
`<ChordScaleExplorer start="GΔ7(♯11)" />`, `<BebopBlocks keySig="C-major" />`, `<Planing shape="triad|seventh|ninth" />`,
`<StackBuilder stack="quartal" />` and `<PolychordBuilder upper="D" lower="C" />`. `lessonJazz.test.ts` checks the
chord-scale table and ch. 32's examples against the engine.

**Set theory (M9c).** `<PitchClassSets set="11 2 3 7" show="normal|prime" />` is the set calculator with the parts a
lesson has reached (`normal`, `prime`, `vector`, `class`, `operation`; none shows the numbers); `op="T7I"` sets the
operation it starts with. `<SetClassTable />` lists every set class. `lessonSets.test.ts` checks the numbers in the text.

**Serialism and minimalism (M9d).** `<ToneRow row="0 3 1 8 7 10 2 11 9 4 6 5" show="forms|matrix" form="RI5" />` is the row
tool with the parts a lesson has reached (`forms`, `matrix`, `groups`; default `forms`). `<ProcessPlayer pattern="E4 G4 A4"
kinds="additive|subtractive" />` plays a pattern's versions (also `lengthening`, `rotation`), and `<PhasePlayer
pattern="x x r x" how="slide|jump" />` two players out of phase (choose one of the two; `r` is a rest, `x` a clap).
`lessonRows.test.ts` checks the rows, forms and tables in the text.

**Progress.** Opening a lesson calls `useLessonStore.markOpened` (persisted in the `settings` table, row
`lessons`): *started*. Finishing the try-it calls `progressStore.recordLessonSession`, which saves the session
with item id `lesson:<id>` and no SRS grade (like targeted weak-spot sessions), so the lesson is *done*. Its
mistakes count towards weak spots like any other.

**Placement test** (M4b, `/placement`). For people who already know some theory: offered on Home until there's
any progress, and linked from the course map. [`placementPlan.ts`](../../src/ui/components/Placement/placementPlan.ts)
builds it from the curriculum, so new lessons join automatically: per lesson a read question, then a hear question
(or a second read), from the try-it drill first, at the try-it's level; a lesson whose drills only write gets one
write question. Chapters 4 (M5b), 9, 16–18 (M6a), 19–21 (M6b), 22–23 (M6c), 26–27 (M7a), 28–29 (M7b), 30 (M7c–M7d), 10–11 (M8a) and 13 (M8b) get one question per lesson (`ONE_QUESTION`), and chapters 12, 14, 15, 24, 25 and 31 one question in all (`ONE_PER_CHAPTER`: its other lessons pass with the first), to stay within 165 questions (161 since M9a), and
drills answered by tapping or writing a rhythm are never asked (`generator.placement === false`). Each question is a one-question `DrillRunner` session; "I don't know this" counts as wrong. A
lesson passes with every answer right; the test stops after the first chapter where fewer than half pass, except a
`ONE_PER_CHAPTER` chapter: one question is too little to stop on, so a wrong answer there fails its lessons and
the test goes on.
`placementProgress` replays the list of right/wrong answers, so the page keeps nothing else. At the end,
`placementStore.record` marks the passed lessons *placed out* (counted as done; *done* still wins once its try-it
is finished) and `progressStore.recordPlacement` gives each tested drill tier an SRS item due in about three weeks
([`srs/placement.ts`](../../src/srs/placement.ts)), skipping items already practised. Answers aren't saved as
sessions or mistakes.

**Mastery** ([`srs/mastery.ts`](../../src/srs/mastery.ts)) comes from the FSRS card of each of the drill's
items (one per tier × mode), taking the best: *new* (never done), *learning*, *familiar* (the scheduler waits at
least 7 days), *mastered* (stability at least 21 days: FSRS expects you'd still recall it with 90% probability
after three weeks).

## 3. Why it's built this way
- One lesson per book section, try-it marks done, mastery from FSRS, `remark-gfm`: see
  [DECISIONS: M4 decisions](../DECISIONS.md).
- Metadata in TypeScript, text in MDX: the course map, the tests and the placement test need lesson
  metadata without loading lesson text, and TypeScript checks it. MDX frontmatter would need another plugin and
  wouldn't be type-checked.
- Components passed in, not imported: lessons stay plain prose, and the set of components lessons can use is in
  one place.
- Lesson text is original (PLAN §8): facts are checked against the sources in [SOURCES.md](../SOURCES.md), and
  nothing is copied. If a passage is ever adapted from a CC BY or CC BY-SA source, it gets a footnote
  (`[^1]` … `[^1]: Adapted from …`) in the format SOURCES.md gives.

## 4. Tools
- **MDX** (mdxjs.com): Markdown where you can also write JSX. Watch out: `{` starts a JavaScript expression and
  `<` a tag, so write them as `&#123;` and `&lt;` in prose. Blank lines are needed around Markdown inside a
  component (as in `<DeeperDive>`).
- **remark-gfm**: GitHub-flavoured Markdown: tables (`| a | b |`), footnotes, strikethrough.
- **React `use()`**: reads a promise during render; the nearest `<Suspense>` shows its fallback until the promise
  resolves. The promise must be the same object on every render, hence the cache in `lessonContent.ts`.

## 5. Changing it safely
- **New lesson:** add it to `LESSONS` in `curriculum.ts` (in course order), write
  `lessons/chNN/<id>.mdx`, and make sure its drills' `section` values match. Tests:
  [`curriculum.test.ts`](../../src/content/curriculum.test.ts) (every lesson has a file and every file a lesson;
  try-its exist; every drill in a chapter with lessons has a lesson) and
  [`LessonPage.test.tsx`](../../src/pages/LessonPage.test.tsx) (renders every lesson: a typo in a component name
  fails here).
- **New widget:** a component in `src/ui/components/Lesson/`, added to `LESSON_COMPONENTS`. Theory goes in the
  engine (e.g. `stepLabels` in `engine/scale.ts`), not the widget.
- **Further reading:** only links that were checked to exist go in `reading.ts`.
- Pitfall: `Staff` redraws whenever its `columns` or `keySignature` change identity. If you also store what its
  `onLayout` reports, memoize them by content (see `LabelledStaff`), or draw → set state → draw loops for ever.
- Pitfall (tests): the lesson text suspends, so render a lesson inside `await act(async () => …)`; otherwise
  React leaves effects queued and the page looks stale.

## 6. Try it yourself
1. Add a `<Tip>` component (a highlighted box) to `lessonComponents.ts` and use it in a lesson.
2. Give `Example` a `tempo` prop so a melody can play faster or slower than 0.7 seconds a note.
