# Decision Log

Non-trivial decisions, newest first. Format: date · decision · alternatives considered · reason. See PLAN §10 and §10b.

---

## 2026-12-23 · A fuller chapter 6

Asked by the user: check chapter 6 against its sources, as for chapters 1–5. The user approved the fuller lessons, the drill and
listening for sus chords, and leaving out the topics below; choices marked (agent) were left open.
- **A drill, `triads.analysis`, with its own generator** (`chordAnalysis`), read only (agent). Lesson 6.4 ended with "Lead-sheet
  symbols", whose chords are close together with nothing doubled, and whose choices all have the same root. *Alt:* a voicing setting
  in the `chord` generator, but its choices and feedback are about quality and inversion, not finding a root.
- **The first level asks for the root, the others for the whole symbol** (agent). The feedback shows the chord next to its stack.
- **The six symbols are a triad on each of the chord's three notes, twice** (agent): over the bass that's drawn, then with another
  quality or another bass. Each root and each quality comes up equally often, so the choices alone give nothing away, and one always
  takes the bass for the root. Tests check that the lowest, highest and doubled notes aren't good guesses. Some symbols are ones
  nobody would write, such as F/D.
- **The bass is always written on the lower staff, and at least one note on the upper** (PR 43 review), judged by `splitGrandStaff`, as
  the staff is. By sound, C♭4 counted as below middle C, but it's written on the upper staff, which left the lower one empty.
- **A wrong root is logged by its place in the chord** (agent), "root answered as 3rd", as the note names say nothing about the slip.
- **"Sus chords" has a hear mode** (approved by the user). The earlier decision was that it couldn't, as Csus2 and Gsus4 share
  their notes. The root is always the lowest note in the drill, and the question says so.
- **A lead sheet is a `RhythmExample` with `chords`** (agent): symbols over the staff, played as quiet block chords under the tune.
  *Alt:* `MelodyExample`, but it only has bars of four quarters, and its chords are Roman numerals from chapter 7.
- **The figures 6 and 6/4 moved from a deeper dive to the main text of 6.3**, as chapter 7 uses them.
- **Not added**: altered chords and added notes beyond add4 and add9, full figured bass (chapter 16) and Roman numerals (chapter 7).

## 2026-12-23 · A fuller chapter 5

Asked by the user: check chapter 5 against its sources, as for chapters 1–4. The user approved the fuller lessons, both drills, and
leaving out the two topics below; choices marked (agent) were left open.
- **Two drills, `intervals.size` and `intervals.inversion`, each with its own generator** (agent), in read and write. *Alt:* new tasks
  in the `interval` generator, but its answers are size and quality together, and its weak spots are pairs of full names.
- **Lesson 5.1 ends with the size drill**, as it teaches size only. It used to end with a drill that also asked for qualities. **5.2
  ends with seconds and thirds** (agent), whose qualities it teaches, and **5.4 with inversion** instead of sixths and sevenths.
- **When writing a size, any accidental is right** (agent): sharps and flats don't change the size, and the question says so.
- **Intervals wider than an octave are asked only in the size drill's last level** (agent). The other drills stay within an octave.
- **The wrong choices for an inversion are the usual slips** (agent): the interval itself, always; the right size with the wrong
  quality; and sizes that add up to 8 or 10. In write, one note stays and the other moves an octave. Unisons and
  octaves are only asked in read.
- **A wrong size falls below or above the right one by chance** (PR 42 review). They were nearly always below, so the largest choice
  was usually right. A test checks that taking the largest or smallest size finds the right one about half the time. Sizes the drill
  doesn't ask about come from the everyday intervals (agent), so a targeted drill has four choices too.
- **Half the time, a wrong size is offered in two qualities, not the right one** (PR 42 review). Otherwise the only size offered twice
  was always the right one. The other two choices are then the answer and the interval itself. The pair is the nearest size with two
  qualities (agent), so it can be further away than sizes that add up to 8 or 10: a 5th has only one everyday quality.
- **When inverting, a played note is spelled like the note the prompt names** (PR 42 review): a keyboard can't tell D♯ from E♭. Typed
  and clicked notes stay as written. Not in the size drill (agent), where the letter is the answer: there, R respells a played note.
- **Interval sizes are picked by typing the size** (PR 42 review), "10" for a 10th, on every level (agent). The first 1 waits for the
  second digit, so a drill can't offer a unison together with sizes from 10 up. A weak spot
  that mixes those up opens the whole level instead, still as a targeted session (PR 42 review).
- **Chords with a double flat and another accidental get more room in lessons** (PR 42 review).
- **Consonance and wide intervals are in the main text of 5.1**, with sound.
- **Naming by ear is part of lesson 5.2** (agent): restful or tense, narrow or wide, then the major scale. Tunes are only a check, and
  the lesson says so.
- **A new test reads every labelled interval in the chapter's examples**, and the table of intervals that sound the same, and works out
  each name with the engine.
- **Not added**: triply augmented intervals, and the physics of why perfect intervals blend.

## 2026-12-23 · A fuller chapter 4

Asked by the user: check chapter 4 against its sources, as for chapters 1–3. The user approved the fuller lessons, pickups and
uneven meters in the examples, and the drill, and leaving out hypermeter; choices marked (agent) were left open.
- **Pickups, conducting and uneven meters are part of the lesson "Meter", and swing of "Tuplets"** (agent). *Alt:* lessons of their
  own, which the book doesn't have.
- **A drill, `rhythm.values`, from the `noteValue` generator** with three new kinds of question: `name`, `rest` and `fit`. It comes
  first in the chapter, and the other rhythm drills move down one place. The lesson used to end with a listening drill, which
  didn't ask for the names it teaches.
- **Rests to choose from are drawn and lettered A–D** (agent), because their names would give the answer away. A screen reader
  does say the names: it has nothing else to go by. In the `name` questions too, the staff's description says what the note or
  rest is called, so with a screen reader both kinds give the answer (PR 41 review).
- **Weak spots puts note values into words where it shows them** (PR 41 review), not where they're logged: "quarter tied to quarter
  answered as quarter note", not "q~ q answered as q". Mistakes saved earlier read well too, and no weak-spot key changes.
- **A weak spot on two names or two rests asks only about those two** (PR 41 review). There are still four choices, and both of the
  two are always among them (agent).
- **A run of tuplet notes that can be read as one group or two is read as two** (PR 41 review; rule by the agent): each group is the
  shortest that leaves whole groups after it. The notes don't say where a group ends, so `3[q 8 8 q]`, a quarter-note triplet with
  its middle note split, is the same as `3[q 8] 3[8 q]`. `3[q q 8 8]` has only one reading, and is one group again. *Alt:* storing
  where each group ends, which every rhythm editor and drill would have to keep up to date.
- **An uneven bar is written with its groups, `5/8:3+2`** (agent), which decide its beams and its louder clicks. *Alt:* guessing them
  from the notes, which can't be done for a bar of five eighths. They're only for lessons; no drill asks about them.
- **The tempo of an uneven bar counts the bottom number's note** (agent), as its beats differ in length.
- **The count-in before a pickup runs on into the pickup's own bar** (agent), so the player hears "1 2 3, 1 2" and comes in on 3.
- **Swing is played as exact triplets, 2 to 1** (agent). The lesson says that real swing varies.
- **A beat that is held or silent has its count in brackets.** A new test reads every rhythm in the lessons, and checks that the bars
  add up and each count is right. It found one example that had been missed.
- **Not added**: hypermeter, which only *Open Music Theory* has here.

## 2026-12-23 · A fuller chapter 3

Asked by the user: check chapter 3 against its sources, as for chapters 1 and 2. The user approved the fuller lessons, the drill
and the level for melodic minor coming down; choices marked (agent) were left open.
- **A drill, `keys.relative-parallel`, with its own generator** (`keyRelation`), in read and write. *Alt:* the "related keys" task
  of the modulation drill, but it works with closely related keys and Roman numerals from chapter 22.
- **The other relation's key is always among the choices** when it exists (agent), as mixing up relative and parallel is the usual
  mistake. The choices are shuffled: in order of signature, the answer's place would give it away.
- **Only keys with up to seven sharps or flats** (agent): D♭ major is never asked for its parallel minor.
- **Coming down is a new last level of `scales.minor`**, so progress saved on the other levels keeps its meaning.
- **That level shows and plays the scale up and down** (agent) in read and hear, as coming down alone melodic and natural minor
  are the same. Write and play ask only for the way down.
- **What each degree does is part of lesson 3.3** (agent), with a method for the "Hearing scale degrees" drill, which no lesson
  taught. *Alt:* a lesson of its own, which the book doesn't have.
- **On a staff without bar lines, a changed accidental is cancelled however far back it was** (agent). The M6c rule looked only one
  note back, so A melodic minor came down with an F that read as F♯. This applies to every such staff, not just chapter 3.
- **Four-part staves follow the same rule** (PR 40 review), and non-chord tones count in the order they sound: on the beat the
  non-chord tone comes first, otherwise the chord tone does. A second eighth is read against the earlier chords too.
- **"Naming a degree by ear" always tries the note below first** (PR 40 review). "The nearest resting note" was wrong for 2̂ in minor,
  which is only a half step below 3̂.
- **The scale builder shows step labels only with degree numbers** (agent): the names left no room, and the caption
  lists the steps. The names take two rows, as they also ran into each other.
- **Not added** (agent): modes, which come in chapter 31.

## 2026-12-22 · A fuller chapter 2

Asked by the user: check chapter 2 against its sources, as for chapter 1. The user approved the fuller lessons, the drill and the
four-clef signatures; choices marked (agent) were left open.
- **"Key" is explained at the start of lesson 2.3** (agent), where it's first needed: a scale with a home note, heard in two phrase
  endings of "Ode to Joy", then the same tune in D. *Alt:* a lesson of its own, which the book doesn't have.
- **A drill, `steps.half-whole`, with its own generator** (`step`), in all four modes. *Alt:* the interval drill limited to 2nds, but
  its answers and explanations use interval names from chapter 5.
- **"Wider than a whole step" is a third answer** in read and hear (agent), so a guess isn't right half the time.
- **A written half step can be C–C♯ or C–D♭**; a whole step must use the next letter (agent), as the lesson says. The third level
  asks for one kind of half step. By ear both kinds are just "a half step".
- **A newcomer's first practice session now has a block to hear** (a result of the planner's rule, which didn't change): the drill
  is the first in chapters 1–2 with that mode.
- **`<SignatureClefs>` and `keySig` on `<MarkedExample>`** are new for lessons.
- **A wrong note a step away by key, but not by letter, isn't called a step** (PR 39 review): E–G♭ is "as far as a whole step, but it
  skips a letter", and C–C𝄪 keeps the same letter. The confusion logged for weak spots is still the distance.
  A note on the start's own key is called that, however it's spelled, and where either half step is accepted the reason names both.
- **Not added** (agent): tuning systems, which *Music Theory 21c* covers here, and exercises on which keys share how many notes.

## 2026-12-21 · A fuller chapter 1, and performance markings (0.12.0)

Asked by the user: check that chapter 1 teaches all that its sources do. The user approved the fixes, the new lesson and the
enharmonic drill; choices marked (agent) were left open.
- **An extra lesson, "Performance markings"**, not in the book: tempo, dynamics, articulation, pauses and repeats, from *Open
  Music Theory* 1.07 and Schmidt-Jones 2.8, 2.9, 3.1 and 3.2. It ends chapter 4, as its examples need note values and bars.
  Like the other extra lesson, it isn't in the placement test.
- **It has a drill of its own** (agent; not in the approved list, but every lesson ends with one): `markings.meaning`, read
  only. Two signs whose meanings overlap (accent and marcato, Largo and Adagio) are never offered together.
- **Markings are one line of text on `rhythm`** (agent; `engine/markings.ts`): `"0:p 0-3:cresc"`. The same text is drawn,
  described and played. *Alt:* a field per sign on each column, which every staff and drill would have to pass on.
- **Accidentals last until the bar line only where `carryAccidentals` is set** (agent): the new examples. Elsewhere the staff
  still repeats the sign on each note. Changing that everywhere would alter how dictation answers look.
- **Stems follow the notes' position** in all pitched rhythms (agent). They all pointed up, against lesson 1.1.
- **Pitch class includes enharmonic names**, as in *Open Music Theory* and chapter 33. The lesson had said "every note with
  that name".
- **Left out** (agent): historical style periods, piano posture and how to draw clefs by hand, which *Open Music Theory* covers.

From the review of PR 37:
- **A slur over stems that point both ways goes above everything**, arched to clear the stems under it. When the stems agree it
  stays by the noteheads.
- **Stems are drawn in the ink colour.** They were black, so hard to see on the dark theme, and had been before this change. On a
  marked note with a pitch, only the notehead takes the mark's colour, as before.
- **Hairpins can share a note**: one that starts where another ends is now played.
- **Articulation questions borrow a hairpin as their fourth option** (agent): "gradually get louder" or "gradually get quieter". It
  overlaps with none of the five, and an accent looks like a short diminuendo. It is never the answer on that level. *Alt:* a new
  sign such as pizzicato, which the lesson would have to teach, or a fermata, which is too close to tenuto.

**Released as 0.12.0** (agent proposed, the user went ahead): a new lesson and two drills are features, which semver gives a minor
version. Until now only milestones had one. *Alt:* 0.11.3, like the fuller lessons in 0.11.2, which added no lesson or drill.

## 2026-12-21 · Table spacing, and e2e in shards (issues 32 and 33)

- **CI's e2e tests run on three runners** (`--shard`), as the layout tests had made the job about twice as long. The user asked
  for the split; three is the agent's choice, as each runner repeats about a minute of setup. *Alt:* fewer layout tests (they found
  18 lessons that were too wide).
- **A final `e2e` job stands for the shards** (agent), so the rule on `main` needs no change. It always runs, because GitHub
  counts a skipped required check as passed. Local hooks and releases still run every test in one go.

- **A boxed table's margin is on its box only** (agent): 16 px, and none on the table. It covers every table in a lesson's
  `.tableWrap`, widgets' included. Boxes that hold a staff keep their 12 px. *Alt:* 16 px on every box, which would also
  move the staves.
- **Step grids follow the same rule** (PR 36 review; 16 px is the agent's choice, to match the other tables). In lessons they had
  28 px. In drills, where only the box's 12 px applied, they gain 4 px. *Alt:* 12 px, which would set them apart from tables.

## 2026-12-20 · Fuller lessons that stand alone (0.11.2)

Asked by the user: fill out the thin lessons, reword "the book's example", and use *Open Music Theory* where it fits. Choices
marked (agent) were left open:
- **Which lessons** (agent): those under about 220 words of text, and the rest of chapters 10, 26 and 29 where something was
  missing. Lessons of 225 to 250 words that already have a reason, a method and examples stay as they were.
- **What was added** (agent): why the idea works, a step-by-step method, and a worked or played example. Not length for its
  own sake: a lesson on one small idea can still be short.
- **Lesson text doesn't say "the book"** (agent). Readers may not have it. A convention is "this course's"; a real piece
  comes with what to listen for. A test enforces it (`curriculum.test.ts`). Footnotes name a source in full.
- **OMT's methods are adapted** (CC BY-SA), reworded, with a footnote in each lesson. Where OMT and the course differ (the
  appoggiatura's direction, 9–8 in fourth species, balanced binary as a type), the lesson keeps the course's usage and says so.
- **Two real melodies are quoted**, both in the public domain: the end of "The Star-Spangled Banner" and the first five notes of
  "Für Elise". Everything else notated is original.
- **Parts of unequal length in a bar share the longest one's length** (agent; a fault found while checking the lessons).
  VexFlow refuses voices that don't match, so a short motive over its augmentation wasn't drawn. The layout test now fails
  if any lesson or drill it opens has a staff that couldn't be drawn.
- **PR 34 review:** two *Open Music Theory* footnote links were dead (hyphens missing), and four lessons had a slip: an
  unmarked pair of parallel octaves, "White Christmas"'s words, a doubling choice, and a third-species line that reached its
  highest note twice. All fixed; the "fix it" exercise built on that line changed with it.
- **Every *Open Music Theory* page a lesson links to on LibreTexts must be in `reading.ts`** (PR 34 review), where links are
  checked before they're added. `curriculum.test.ts` enforces it. Two pages cited in chapter 9 weren't listed, so they joined
  the pop progressions' further reading (agent).
- **Released as 0.11.2**, at the user's request, before they test the whole app.

## 2026-12-20 · Finish the bar, and the header on phones (0.11.1)

Asked by the user; choices marked (agent) were left open:
- **The given start of a bar is fixed** in "Finish the bar" too. The checker already marked an answer wrong if it changed.
  There the given notes can still be selected (agent), because the selection is where the next note goes: deleting your
  first note and typing another puts it back in its place.
- **The header's links wrap onto rows of their own in a narrow window** (agent: below 1000 px), and on phones (below 640 px)
  the header scrolls away with the page, since two rows of links and the piano dock would leave little room. *Alt:* a menu
  button (an extra press for every link); a strip that scrolls sideways (hides links).
- **Wide lesson tables scroll in a box of their own** (PR 31 review; agent: a wrapper, `ProseTable`, given to MDX as its
  `table`). *Alt:* `display: block` on the table, which needs no component, but can stop a screen reader treating it as a
  table.
- **The layout test opens every lesson, and every drill's first question, at 390 px** (PR 31 review). It opens deeper dives
  and waits for the font and every staff before measuring. Agent: every mode and level of each drill, as a fault can be in
  one level only. It costs about two minutes on a laptop. The questions are the same each run; `LAYOUT_SEED` picks others.
- **This is 0.11.1**, as v0.11.0 was already released. After it, the user tests the whole app before anything new starts.

## 2026-12-20 · Given notes stay put (after M10)

Asked by the user; choices marked (agent) were left open:
- **Melodic dictation's given first note is fixed**, with its rhythm, in both versions of the drill (`lockedColumns`). Clear
  goes back to it. Before, Clear took it away and the next note typed became the first.
- **`StaffAnswer` locks given notes when a column takes one note** (agent). That covers melodic dictation, and also scales
  and jazz scales, whose given first note had the same fault. Intervals, figured bass and jazz guide tones stay unlocked: there you
  add notes to the given column. *Alt:* a flag on each question, which says nothing more today.
- **Unit tests have 30 s each, not Vitest's 5 s** (agent). `modulation.test.ts` passed 5 s on GitHub's runners and failed
  `main`'s CI and the v0.11.0 release, with nothing wrong; another test had done so after M9. *Alt:* raise one test at a
  time, which waits for the next failure.
- **Not changed: finishing a bar of rhythm** (`RhythmAnswer`), where Clear still removes the given start.

## 2026-12-19 · M10 review fixes (PR 29)

Asked by the user's review; choices marked (agent) were left open by it:
- **The given first bass note is fixed.** `StaffEntry` takes `lockedColumns`: those columns can't be selected, changed or
  deleted, and Clear goes back to them. Before, Clear took the given note too, and the rest of the line shifted by a chord.
  Only harmonic dictation uses it (agent): melodic dictation's given first note can still be cleared.
- **Level 1 has five or six chords**; the others keep four or five.
- **The bass doesn't leap a 7th** where the note's other octave is a step away (mostly IV⁶–V and ii⁶–V). An option of the
  voicing, `smoothBass`, which only this drill turns on (agent: it also rules out leaps wider than an octave). *Alt:* change
  the voicing everywhere, which would alter other drills.
- **The lesson covers the plagal ending**, and how it differs from V–I.
- **The lesson's bass-note table has vii°⁶ on 2̂**, and says the drill leaves it out. The sentence above it now says "the most
  common chords" (agent), as iii and others are missing too.

## 2026-12-19 · M10 decisions (harmonic dictation, PLAN §7.8)

Asked and decided by the user (§10b):
- **Bass and numerals are answered together**: one screen, in any order, one Check (a new `bassNumerals` answer). *Alt:* in
  turn, the bass corrected before the numerals (needs two-step questions); all four parts.
- **Right only when everything is**: every bass note, in any octave, and every numeral. Each wrong chord is explained, with
  which half was wrong, and logged as a weak spot. *Alt:* partial credit; the bass decides.
- **Four levels, each adding a skill**: I, IV and V in major; ii and vi; first inversions and V⁷; minor keys. Four or five
  chords, the first given (level 1: five or six, from the review). *Alt:* six, with the cadential six-four and chromatic chords; two.
- **In chapter 9, with a short extra lesson** on a method (bass, chord, cadence), which isn't from the book. *Alt:* the drill
  only; chapter 26.

Made while building (agent):
- **Progressions are generated from a table of usual successors** (`NEXT`), tested against the flowchart. *Alt:* lists in the
  drill JSON, as `progression.hearing` has, which run out soon. Steps that are hard to hear or clumsy in the bass are left
  out: V–V⁷ and vi–IV⁶ (the bass holds), tritone and augmented leaps, V⁷–I⁶.
- **About two in three end on I**; the others stop on V or go to vi. The top voice may end on any note of the last chord, so it
  doesn't give the cadence away.
- **Spelling counts**, as in melodic dictation: G♯, not A♭, for the leading tone of A minor.
- **An extra lesson has no book sections, and its drills have the chapter's number alone as their `section`** ("9"). They sort
  after the chapter's other drills, and pages say "an extra, not in the book". *Alt:* borrow §9.8, which would be untrue.
- **Not in the placement test** (still 165 questions): writing by ear is left out, as for the other dictations. The extra
  lesson is therefore never "placed out".
- **The targeted drill for a weak spot here is the same level**, not narrowed (like melodic dictation).
- **No aural-skills textbook is linked**: *Foundations of Aural Skills* refused automated access, so neither its pages nor its
  license could be checked. The lesson's method is in our own words; its reading is the pages lesson 9.4 already links.
- **A slow test got more time**: "never gives the answer away" (`voiceLeading.test.ts`) passed its 5 s limit on GitHub's runner.

## 2026-12-19 · M9d second review (PR 28)

Asked by the user's review:
- **The piano dock keeps its height whichever hint it shows** ("Computer keys paused…" or "Computer keys: A–;…"): both sit in
  one grid cell, the other unseen and hidden from screen readers. In a narrow window they wrap differently, and at the end
  of a page the shorter dock moved Check from under the pointer.
- **The one-press test also runs as the reviewer found the fault**: dock on show, 390 and 600 px wide, 844 tall, scrolled to
  the end, on a plain, a four-part and a counterpoint staff. The earlier test hid the dock.
- **The header's width on phones goes to the roadmap** (PLAN §11).

## 2026-12-19 · M9d review fixes (PR 28)

Asked by the user's review; choices marked (agent) were left open by it:
- **Forms that complete the row's first half are compared by their notes.** The row's own retrograde is left out under any
  name, and each form is listed once with both names, "I₁₀ (also RI₄)" in Webern's op. 21 (agent: both names, since either
  may be in an analysis).
- **Two more slips are named when writing a form**: n minus each number, and n added to each number, which work only for a
  row starting on 0. They're checked first, as by chance they can start on the form's number.
- **Feedback by ear describes the shape only.** "It ends with the notes it began with" was false for a transposed
  retrograde.
- **Minimalist patterns: "low E" and "high E"** when a letter comes in two octaves (agent). *Alt:* octave numbers, which
  the drill doesn't otherwise use. The other feedback about a pattern uses the same names.
- **An unclear E is worded by whoever reads it**: the parser says which reading it chose, the set calculator and the row
  tool say it in their own words.
- **Wide staves scroll in their own box** (agent). *Alt:* shrink twelve notes to a phone's width (too small to tap), or wrap
  them (a row reads as one line). When writing, the note just written and the free slot after it stay in view.
  `renderStaff` had let VexFlow fix the box's width, so a single staff could neither scroll nor shrink.
- **A touch on a staff that scrolls counts when it's a click**, so that swiping doesn't write a note (agent).
- **The help under a staff keeps its height** (`EntryHelp`), in all three places you write notes: the four-part and
  counterpoint staves had the same fault (agent). A browser test holds the button down and checks it hasn't moved.

## 2026-12-19 · After M9: harmonic dictation next

Decided by the user:
- **M10 is harmonic dictation** (PLAN §7.8), which no milestone had taken. *Alt:* start on the roadmap.
- **Phrases in 3/4 go to the roadmap** (PLAN §11): one example is affected, and its lesson says so.
- **The planned `content/examples/` folder is dropped from the docs.** Examples live in the lessons and the other content
  files.

## 2026-12-19 · M9d decisions (serialism and minimalism, ch. 34–35)

Asked and decided by the user (§10b):
- **Two row drills**: `rows.forms` (name a form; read, hear) and `rows.write` (work one out; read, write, play). *Alt:*
  naming only; a third that fills in a matrix.
- **One small minimalism drill**, `minimalism.processes` (read, hear), a little beyond the plan's "listening and
  exploration", so that ch. 35's lessons finish like the others and it has a placement question. *Alt:* players only, with
  an optional try-it; borrowing another chapter's drill.
- **The row tool is in the lessons and in a Sandbox tab, "Tone rows"**; the minimalism players stay in the lessons. *Alt:*
  both in the Sandbox; lessons only.

Made while building (agent):
- **Forms are numbered as in the book and Open Music Theory**: 0 is always C, P and I go by their first note, R and RI by
  their last. The first lesson says that others call the first row P₀ on any note.
- **By ear, only the kind is asked**, at every level: without perfect pitch a number can't be heard. The melody keeps the
  row's shape, turned over or reversed, so there is something to hear. The first level uses five notes.
- **Famous rows are given as facts** (op. 25, and Webern's opp. 21 and 24), as numbers, with credit. The course's own row
  and every minimalist pattern are original, since Glass's and Reich's are in copyright. *Alt:* quote them.
- **Glass's *Two Pages* is dated 1968**, as in the composer's own list; the book has 1969.
- **In the phase player the second part has another sound**, and while sliding it plays one extra step in the same time.
  "Jump a step" does without the slide, as in *Clapping Music*.
- **Placement: one question each for ch. 34 and 35**, 165 in all. Ch. 34 asks for a form with its number (`ASKS_FOR`), since
  its first lesson's question uses only five notes.
- **The course map has no "Later chapters" card** now that every chapter has lessons.

## 2026-12-19 · M9c review fixes (PR 26)

Asked by the user's review; choices marked (agent) were left open by it:
- **Staves get wider for crowded chords**: `LabelledStaff` adds room for noteheads a 2nd apart and for each accidental
  after the first (agent). *Alt:* write the sets as rising notes, which would have left the fault for the next cluster.
  Two examples ran off: (0137), and the cluster and 4ths in the interval-vector lesson. Browser tests measure every
  notehead and accidental against its staff, in the ch. 33 lessons and drill feedback.
- **The set drills' answers are always rising notes**, not clusters, for finding n and Z partners too (agent).
- **A tie's explanation names the comparison that settled it**, for each order with the same span: "its next-to-last note
  is 7 half steps above the first, against 6". Tested on every set of 3 to 6 notes that ties.
- **Latched notes are in the set exactly while they're on.** So Submit, or turning the latch off, empties the set, as it
  empties the keyboard (agent). Held notes still add up, and letting go doesn't shrink the set.
- **Typed sets**: a prime form can be run together if it starts on 0 (`0148`); 10 and 11 alone stay numbers (agent). T is
  10. E is 11 in a prime form or a row of numbers, and the note E among note names, when alone, or when the row has both
  (agent); the calculator says which when it's unclear. A text that can't be read shows no results.
- **Z questions pick the size first**, so 4, 5 and 6 notes come up equally. The only 4-note pair is then a third of them.
  The lesson and the feedback give the six-note shortcut, the complement.
- **Every Sandbox tab fits a phone**: the tabs wrap (agent; *alt:* a scrolling strip, which hides some), the key selector
  may shrink, and the Chord ladder's rungs take two lines, a second overflow the new test found.

## 2026-12-18 · M9c decisions (set theory, ch. 33)

Asked and decided by the user (§10b):
- **Three drills**: `sets.forms` (read), `sets.classes` (read) and `sets.operations` (read, play). *Alt:* two, or a
  fourth for hearing set classes, which the book doesn't cover.
- **A new answer kind, `numbers`**: twelve buttons or typing, so a form has to be worked out. Set classes, Z-relations
  and finding n stay multiple choice. *Alt:* multiple choice only (answers can be found by elimination); notes on a
  staff (no use for prime forms and vectors).
- **The calculator is one component in the lessons and in a Sandbox tab**, where it takes held notes. The Live Namer
  doesn't change. *Alt:* lessons only, or a set switch in the namer.

Made while building (agent):
- **Rahn's method, as the book uses.** Forte's six different prime forms are noted in the calculator and the table, and
  the prime-form drill never asks for them. A test works out Forte's method too and finds exactly those six.
- **Only the Forte numbers are a table** (`engine/setTheory.ts`); prime forms, vectors, Z-relations and complements are
  computed, and the table is tested against every set there is. All 208 rows match both the book and Wikipedia's list.
- **Misprints in the book left out of the fixtures**: the vectors of 5–13 and 6–2 in its tables (a footnote mark runs
  into the digits), of 6–Z43 (233331 for 322332), and of the half-diminished 7th in §33.4's text (012011 for 012111).
- **One flat engine module**, not the `postTonal/` folder sketched in PLAN §3, like `voiceLeading.ts` before it.
- **Tₙ and TₙI answers count in any order**; normal and prime form have to be exact.
- **Spelling on the staff**: letters aren't repeated where that can be avoided, and a natural never follows a sharp or
  flat on its letter, where it would be unclear.
- **In the Sandbox, a set grows while any note is held** and stays when the notes are let go.
- **Placement: one question for ch. 33**, 163 in all. The first lesson asks it, but borrows the prime-form lesson's
  question (`ASKS_FOR`): its own, notes as numbers, is too easy to pass a whole chapter on.

## 2026-12-18 · M9b review fixes (PR 25)

Asked by the user's review; choices marked (agent) were left open by it:
- **A scale fits when it has every chord note, no two half steps in a row, and no major 3rd over a minor chord.** The
  first version filled each gap with as few notes as it could, so it missed scales and marked them wrong: the altered
  scale for 7(♯5); Lydian-Dominant, altered and half–whole octatonic for 7(♭5); half–whole octatonic for 7. Mixolydian
  ♭6 for 7(♯5) passes too. All are under "Also possible", accepted in Write and Play, and never offered as wrong. The
  table's scales stay the usual answers. The drill's 17 chords are tested against all 14 offered scales.
- **Gaps list only fills that lead to a scale** (agent), so C7 offers D, or D♭ and E♭, and CΔ7 only D. A chord that is
  already a scale, like C13(♯11), says there are none.
- **"Play a scale that fits" ends on the top root**, in any octave, not after a fixed count (agent): 7(♭5) takes scales
  of 6, 7 and 8 notes. `steps` answers have an optional `until`. *Alt:* state the count, which would rule scales out.
- **Functional examples have no parallel 5ths or octaves**, in the lesson and the drill. Tested in all 15 keys.
- **Polychords never add up to one ordinary triad or seventh chord** (E♭ over Cm is Cm7). By ear, stacks and polychords
  both play as the whole chord, its lower half, its upper half, and the whole again (agent).
- **The ninth chord on 7 of a key is named** m7(♭5,♭9). Planing labels fall back to note names, never a bare root.
- **Guide tones avoid leaps**: moving past a whole step costs extra in `voiceJazz`. In every progression and key they
  now move by step where the roots fall a 5th or a half step, and by a 3rd at most elsewhere, as the caption says.
  **Spread voicings still shift now and then** (F9(13) to B♭Δ9), because of PR 24's rule against a 3rd above a root
  below C3, so their caption says so instead.

## 2026-12-18 · M9b decisions (jazz progressions and scales, ch. 31.8–31.11; impressionism, ch. 32)

Asked and decided by the user (§10b):
- **Three drills**: `jazz.progressions` (read, hear), `jazz.scales` (read, write, hear, play; its last level matches
  scales to chords) and `impressionism.sonorities` (read, hear). *Alt:* two drills, or four.
- **The chord-scale tool is an explorer only**: the chord's notes, the gaps, the scales, each playable over the chord.
  *Alt:* also a looping play-along.
- **The Live Namer doesn't change**: stacks and polychords are named only in the ch. 32 builders. *Alt:* extra
  readings in the namer, or a second switch.

Made while building (agent):
- **Chord-scales are computed, not listed** (`engine/chordScale.ts`), by §31.10's own method: fill the gaps with whole
  and half steps, no two half steps in a row, no major 3rd in a minor chord. That gives the book's table exactly.
  Where it allows more (Cm7 also takes Phrygian and Phrygian-Dorian), the explorer lists the extras as "Also
  possible" and the drill never offers one as a wrong answer. (The first version missed some: see the review fixes.)
- **Cm13(♯11) has no scale by these rules**, the only chord of §31.4 without one, and the explorer says so.
- **Scale names are the book's** ("diminished-whole tone"), with the common one beside it ("altered").
- **Spelling**: the seven-note modes need one letter a note. The altered, blues, bebop and symmetric scales, and any
  scale written for a chord, are checked by sound, since the book calls many spellings right.
- **The whole tone scale is spelled with ♭7**, as §31.9 has it, where M1 had ♯6 (nothing showed it until now).
- **`JAZZ_PROGRESSIONS` moved to `exercises/jazzProgressions.ts`**, shared by two drills and the voicing widget. Lowered
  roots are written as on a lead sheet: ♭II7 in B♭ is B7, not C♭7.
- **Polychord halves stay on their own staves** (the lower below middle C) and are labelled "D over C" in text. The
  builder draws the book's horizontal line.
- **One misprint left out of the fixtures**: §31.12's E♭ "whole-half" octatonic answer goes half step first.
- **One placement question for all of ch. 32**, as for ch. 31: 162 in all.

## 2026-12-18 · M9a review fixes (PR 24)

Asked by the user's review; choices marked (agent) were left open by it:
- **With "Jazz chords" on, triads, sevenths and sus chords keep their ordinary name and numeral** in every
  inversion: Cm/E♭ and C°/E♭ were read as 6th chords without their 5th, and B°7/F as E♯°7. Tested for every triad
  and seventh quality, every inversion, all 12 roots, in four keys.
- **First exception, the same everywhere: the first inversion of a complete m7 or ø7 is a 6th chord** (agent).
  C–E–G–A is C6, E♭–G–B♭–C is E♭6, E♭–G♭–B♭–C is E♭m6, each with the inversion (Am7/C, Cm7/E♭, Cø7/E♭) and its
  numeral first under "Could also be read as". It follows from C–E–G–A = C6, and from the lesson: the lowest note is
  the root. *Alt:* the inversion everywhere but C6 (the same shape would get two names depending on its root).
- **Second exception: a 7(♭5) is named from its root in the bass** (second review). C7(♭5) and G♭7(♭5) have the
  same notes, and the ordinary namer keeps only the one that fits the key better, so A♭7(♭5) in C major came out as
  D7(♭5)/A♭ with no alternative. Now the bass decides and the other is listed. The root takes the name the ordinary
  reading gives its bass, or the plain name of a white key (E, not F♭). On its 3rd or 7th, and with the switch off,
  nothing changes.
- **A °7 named as an inversion also lists the °7 on its bass** (second review): D♯°7/C in C major offers C°7. B°7/F in
  C minor stays the main name, since the key settles which °7 it is.
- **A chord standing on its root comes before any inversion** of another. The namer also knows full 11th and 13th
  chords (11, 13, Δ13, 13(♭9), 13(♯9)), 7(♯11), Δ7(♯11), 9(♯5), 7(♭13), 7(♭9,♭13) and 7(♯11,13); Δ11 and mΔ11 too
  (agent), since DΔ11 and DmΔ11 are in the lesson on writing chords. Each is tested on all 12 roots.
- **"-" right after the root is minor**, before 9, 11 and 13 too (C-9 = Cm9); after a number or in brackets it's a
  flat (C7-9, C(-9)). C-5 stays a triad with a ♭5 (agent). Capitals read as well: CmMaj7, CMA7, CMI7.
- **C+7 is spelled with G♯**, as the book's §31.1 prints it and the lesson says: the symbol names an augmented
  triad. C7(♯5), an altered dominant, keeps A♭.
- **No spread voicing has a 3rd right above a root below C3** (G2–B2–F3 is muddy): the chord takes its 7th lower
  or goes up an octave, so these roots run from C3 to B3. *Alt (agent):* a cost, which would still let one through.
- **A lesson widget's select shrinks to fit**: its longest option made the voicing lesson 25px too wide for a
  phone with Linux's fonts. The phone test now also runs with wider letter spacing, so it fails on any system.

## 2026-12-18 · M9 decisions, and M9a (jazz chords, symbols and voicings: ch. 31.1–31.7)

Asked and decided by the user (§10b):
- **M9 ships in four parts, one version.** M9a: ch. 31.1–31.7 (chord symbols, voicings). M9b: 31.8–31.11 and
  ch. 32. M9c: ch. 33 (set theory). M9d: ch. 34–35. Version 0.10.0 and its tag come after M9d; until then entries
  go under CHANGELOG "[Unreleased]".
- **Jazz chords are a module of their own** (`engine/jazz.ts`): a list of members counted from the major scale of
  the root, next to `chord.ts` and its fixed qualities. *Alt:* add ninths, thirteenths and alterations to
  `chord.ts` as more qualities, which would reach Roman numerals, figured bass and every existing drill.
- **The Live Namer names jazz chords only when asked**: a "Jazz chords" switch, off by default and remembered
  (`settingsStore.jazzNamer`). *Alt:* always on (classical learners would see C6 for Am7/C); lesson only.
- **Two drills, chords then voicings**: `jazz.chords` and `jazz.voicings`. *Alt:* one drill with more tiers.

Made while building (agent):
- **Symbols are written as in the book**: Δ for a major 7th, alterations in brackets, C9(13) for a 13th chord
  without its 11th (C13 strictly has every note). The parser also reads maj, M, ma, –, -, ø, °, +, #, b and 69, and
  shows its reading in the book's style. "alt" is refused with a reason: it names a choice of chords, not one.
- **Two spellings, both right.** `tones` follow the rule (♯9 of C is D♯); `shown` is the readable one the book
  prints (E♭, and a natural rather than C♭ or a double accidental). Write questions take either.
- **The namer's jazz reading yields to the ordinary one** for triads, sevenths and sus chords (corrected in the
  PR 24 review fixes above, with two exceptions: the first inversion of m7 and ø7, and 7(♭5)). With the root in the bass,
  alternatives are only chords with the same notes, or, up to four notes, a voicing without its root.
- **Voicings are chosen as a path** (`voiceJazz`): each chord has a few candidates and the one whose upper notes
  move least over the whole progression wins, so the 3rd and 7th take turns as the book describes.
- **Notes on the grand staff still split at middle C**, so a right-hand note can be on the bass staff; the widget
  says so. *Alt:* split by hand, which needs ledger lines for low right-hand notes.
- **One placement question for all of ch. 31** (`ONE_PER_CHAPTER`), as for ch. 12, 14, 15, 24 and 25: 161 in all,
  within the budget of 165.
- **The jazz ear questions ask for the type, not the root**, and the voicing drill has no targeted sessions yet:
  its answers (spread or close) are too few to narrow.

## 2026-12-18 · M8d review fixes (PR 23)

Asked by the user's review:
- **A type question's prompt looks the same whatever the form.** Sections, repeat signs and "again" gave ternary
  (three sections) away from binary (two). Now the piece is written out as played (`playedPiece`): read shows the
  score with its phrases numbered 1–8 and no sections, repeat signs or cadences; hear shows a timeline of eight
  numbered phrases. Ternary is written `A:: | B: | A:` (or `A: | B:: | A:`), so it's eight phrases long as played,
  like every binary type. `FormPiece`'s `quiz` does the same for a small form. Continuity and principle questions
  keep numbered sections: those are only asked of binary pieces. A test checks the prompt's shape is the same for
  every form, read and heard. *Alt:* equal blocks with no numbers (less to talk about in feedback).
- **Developments develop earlier themes.** A random development's phrases open like A's or B's, in vi, ii or IV;
  so do the lesson pieces' (sonata, monothematic, sonata rondo; each passes in seven keys). A random retransition
  never opens like the refrain it leads back to.
- **The minuet and trio is a compound ternary in 4/4.** The phrase library is in 4/4 only, so the example is now
  "an original compound ternary with a minuet and trio's plan", and the lesson says real minuets are in triple
  meter (3/4), with a mistake about hearing one in four. *Alt:* a 3/4 phrase library (a larger change, for a
  later milestone if wanted).
- **Simple binary's last phrase opens with a new idea**, not phrase 2's opening.
- **`formProblems` checks leaps as played**: where a repeat goes back to its section's start, too.
- **K. 310's recapitulation is split**: TR 88–103, S 104–128, C 129–133. OMT 3.8 matches bars 97–103 with 16–22
  and puts the ESC at bar 129.
- **Slow generator tests have explicit timeouts** (30 s); the double-period test in `phrase.test.ts` runs 60
  seeds, not 120.
- **A ch. 24 quiz about a piece's halves numbers its sections** (`FormPiece numbered="sections"`, as written with
  repeat signs), as the continuity drill does: the lesson has already said the piece is binary or ternary, and
  the questions ("Listen to section 1", "the second half", "the middle") need sections to point at. Only "Rounded
  binary or ternary?" asks the form, so only it numbers phrases. The first piece in 24.1 isn't a quiz: its text
  describes sections, keys and cadences. A test keeps phrase-numbered quiz captions free of "section".
  *Alt:* reword every caption to phrase numbers (awkward with repeats written out).

## 2026-12-18 · M8d decisions (binary, ternary, sonata and rondo forms: ch. 24 and 25)

Asked and decided by the user (§10b):
- **Ch. 25 has playable miniatures.** The app builds an original sonata, sonatina, monothematic sonata, five- and
  seven-part rondo and sonata rondo from the M8b phrase library, each playable with its timeline following. Named
  works (Mozart K. 310 I, Park Op. 7 III, Beethoven Op. 13 III; for ch. 24 Mozart K. 183 III and Rachmaninoff Op. 3
  No. 2) are timelines of sections, bars and keys with links to their source and to IMSLP: nothing transcribed,
  no sound. *Alt:* named works only (nothing to hear, no drill by ear); transcribing public-domain excerpts
  (outside the content rules).
- **The ch. 24 drill asks one property at a time.** Of an original piece: its type (simple, balanced or rounded
  binary, or ternary), sectional or continuous, or whether it follows the binary principle. Tiers add types and
  properties. Read: a staff with phrases numbered, and numerals (each new key named where it starts), no cadences;
  hear: a timeline of numbered phrases (sections for continuity and principle; see the review fixes above). *Alt:* the full name at once ("two-reprise
  continuous rounded binary"), as a multi-part answer.
- **The ch. 25 drill names the large form**, from a plan of sections, themes and keys (read) or from a played
  miniature with its large sections numbered (hear), and asks which key an episode or secondary theme is in (V,
  IV or vi), after the first section. *Alt:* name each section's function; key questions only.

Made while building (agent):
- **One text format for every piece** (`exercises/forms.ts`): sections split by `|`, each a theme (A, B, C, Dev;
  T, K, R for transition, closing, retransition), an optional name, `::` when repeated, then phrases as
  `opening@key/ending@key` from `content/phrases.ts`. An ending in another key makes the phrase modulate; the
  opening's chords are in its key, the ending's in its own. The lesson widget and both drills read it, so they
  can't disagree, and the drills store it as the question's data.
- **The engine judges by what phrases do** (`engine/form.ts`): each phrase's opening, ending, cadence and the key
  it cadences in. Ternary: three sections, the third the first again, phrase for phrase, and a middle at least as
  long and closed with an authentic cadence (the book's "proportion" and "nature" tests). Rounded binary: the second
  half starts with something else, then brings back the opening, ending in the tonic. Balanced: the first half
  ends authentic outside the tonic and the second ends with the same ending in the tonic. Rounded wins over
  balanced when both hold. Sectional: the first section ends authentic in the tonic. Large forms go by their letter
  scheme (A B A C A or A B A B A, A B A C A B A, A B A Dev A B A, A B Dev A B, A B A B); every refrain or primary
  theme is in the tonic, and a sonata's or sonatina's B is first away from the tonic, then in it.
- **Keys away from the tonic** are I, ii, iii, IV, V, vi of a major key (`keyAt`). In a minor key the material's
  3rd is lowered, its 7th too unless it sounds over V, and its 6th unless it steps to a raised 7th (melodic minor:
  no augmented 2nd); the chords become the minor key's (i, ii°, III, iv, V, VI).
- **Each half phrase may move an octave** so that the melody never leaps more than an octave where keys change,
  and stays from A3 to C6: the shifts are chosen together, fewest big leaps first, then fewest moved halves
  (`halfShifts`). Each half starts from its own key's register, so the line can't drift.
- **Every piece is checked** (`formProblems`): part-writing faults in each half in its own key, parallels across
  the phrase, the cadence read back in its key, the melody's and bass's range, and no leap over an octave or by an
  augmented interval. The example pieces pass in C, G, F, D, B♭, E♭ and A (tested); the drills retry until a
  random piece passes and classifies as asked.
- **A large form is counted by its large sections**: a transition, closing or retransition is counted with the
  section before it (`largeGroups`). The hear prompt numbers those; the read plan labels them by theme letter, with
  the keys under them. Timelines label keys the book's way, a major key's tonic in capitals and a minor key's in
  lower case ("C", "a"), with the full name for screen readers; a phrase's cadence goes in its box ("a′ PAC").
- **A large form plays a little faster** (a quarter = 0.36 s, against 0.42 s for a small form): the miniatures
  run about a minute and a half.
- **Named works' bar numbers come from Open Music Theory 2e** (3.6, 3.8, 3.9) and, for the Rachmaninoff, from the
  book's figures; each was checked against the page, and the IMSLP links against IMSLP (2026-12-18). Where a source
  gives no boundary (where the Pathétique's first episode begins), spans are merged and a note says why. Bars a source leaves unassigned (Rachmaninoff 43–44) are left blank.
- **The compound ternary is a six-section piece** (two reprises of the minuet, two of the trio, the minuet again
  without repeats). The engine's small forms take two or three sections, so its lesson explains it and the
  widget gives no automatic name.
- **Ch. 24 and 25 get one placement question each** (`ONE_PER_CHAPTER`): each chapter's lessons share one drill.
  160 questions.

---

## 2026-12-18 · M8c decisions (accompaniment textures and contrast between sections: ch. 14 and 15)

Asked and decided by the user (§10b):
- **Drums are Tone.js synths.** Kick, snare, side stick, hi-hat and clave are built from the Tone.js synths
  already in the bundle (membrane, noise and metal synths). No new dependency and no sample files. On MIDI out
  they go on channel 10, at their General MIDI drum notes (kick 36, side stick 37, snare 38, closed hi-hat 42,
  claves 75). *Alt:* piano only (a clave on a high C doesn't sound like a clave); drum samples (realistic, but
  assets and a license to check).
- **The ch. 14 drill names the pattern, read and hear.** An original progression plays with one accompaniment;
  name it (chorale texture, arpeggios, Alberti bass, the "1 (2) &" and "Barbara Ann" rhythms, repeated eighths or
  quarters, afterbeats, polka and reggae offbeats, 3+3+2, the 3–2 son clave, the reggaeton beat, and the longer
  groupings of 3s and 2s). Read mode shows it on a staff and a step grid. Tiers go from piano textures to the
  grooves. *Alt:* also tapping the 3+3+2 and clave back; by ear only.
- **The ch. 15 drill asks which element changed.** Two sections of an original tune play, the second with one of
  the book's elements changed: harmony (major to minor), rhythm, timbre, texture, articulation, dynamics or
  register. Melody changes are left to the lessons (a new tune changes everything at once). Dynamics need a
  velocity on timed notes. *Alt:* analysis prompts only (no SRS); "same or changed" for each element in turn.
- **Patterns are shown on a staff and a step grid.** Pitched parts on staves, every part (drums too) as a row of
  sixteenth steps, highlighted as it plays (the M8b playback following). The pattern player lets you choose the
  pattern, progression and tempo, and mute parts. *Alt:* grid only (Alberti bass and arpeggios lose their
  shape); staff only.

Asked by the user with the milestone:
- **Stems go by where the notes sit** in `renderLines` (every part there is one voice on its own staff): a note on
  or above the middle line has its stem down, below it up; a beamed group takes one direction from the note
  farthest from the middle line, down when the farthest above and below are equally far (`stemDirection`, after
  Gould, *Behind Bars*). Before, every stem went up.

Made while building (agent):
- **Patterns are data in sixteenth steps** (`engine/texture.ts`): a part is a role (chords, bass, a broken chord,
  or a drum) and its onsets in a cycle of one or two bars of 4/4. The same data draws the staff, the grid and the
  sound, so they can't disagree. A part's written length runs to its next onset unless it says otherwise, and a
  separate `play` length lets a chord sound detached while it's still written as a quarter or an eighth note
  (repeated quarters, the "Barbara Ann" rhythm, polka and reggae chords). Lengths are written as tied notes that
  start where the usual notation allows (`stepValues`: a quarter on a beat, a half on beat 1 or 3).
- **Each pattern has its own tempo** (a chorale at 76, an Alberti bass at 120, the "Barbara Ann" rhythm at 132,
  reggae at 76…), as the styles are played; the pattern player's slider changes it.
- **A chord struck up to an eighth before a change belongs to the next chord** (an anticipation: the "Barbara
  Ann" rhythm's "and" of 4). Otherwise a note held over a change is cut there and the new chord struck.
- **The chorale texture is realized, not stored:** a harmony that changes every half bar (each progression's
  bar chords with another between, written out per progression: `TextureProgression.chorale`), a top voice chosen
  beat by beat (a chord tone from G4 to G5, the nearest to the last that isn't the same note), the rest of the
  chord close under it, and a bass on the root, then the third. It's a texture example, not a model of
  part-writing; the voice-leading chapters do that. (Changed in the PR 22 review: it kept one chord a bar.)
- **Progressions are common ones, not songs** (`content/textureProgressions.ts`: I–V–vi–IV, the 50s progression,
  I–IV–V–I, vi–IV–I–V, I–ii–IV–V).
- **A synth lead is always built in** (a sawtooth PolySynth, not the piano), for the contrast drill's timbre
  change. It isn't sent to MIDI out: with "MIDI output only" a synth melody still sounds from the computer.
  Drums are sent to MIDI out on channel 10, everything else on the chosen channel. In an exported .mid file the
  lead is on channel 2 and the drums on channel 10.
- **Contrast elements as the drill hears them:** texture is full (melody, chords and bass) or thin (no chords);
  rhythm is the accompaniment in quarters or eighths; harmony is major or minor (the chords in minor, the melody's
  3rd, 6th and 7th lowered except the 7th over V); dynamics soft, medium or loud (velocities 42, 74, 112);
  articulation legato or staccato (notes held 35 %); register the middle or an octave up. The tunes are the first
  four bars of the M8b originals with no sevenths or blues.
- **Ch. 14 and 15 get one placement question each** (`ONE_PER_CHAPTER`), like ch. 12: their lessons share one
  drill, and they're mostly listening. 158 questions.
- **3+3+2 is named as the book names it** (and the tresillo, for the Cuban rhythm it comes from), and the son
  clave is checked against Wikipedia's one-bar grid of sixteenths (0, 3, 6, 10, 12): ours is the same over two bars
  (0, 6, 12, 20, 24), as the book writes it.
- **A two-bar step grid is two blocks of rows**, one per bar, one under the other, so the second bar of the
  clave is on screen without scrolling.
- **Lesson widget props are tested** (`content/lessonTextures.test.ts`): every `PatternPlayer` names real patterns
  and a progression; every `ContrastExample` names a contrast tune, real settings, a change in every section, and
  as many changes as its caption counts.

---

## 2026-12-18 · M8c re-review fixes (PR 22)

- **A heard accompaniment question shows numbered bars, not chords.** The chorale has two chords a bar and every
  other pattern one, so the number of boxes gave it away. The hear prompt's timeline is "Bar 1" to "Bar 4"
  (`barTimeline`), with no numerals in labels, details or "Now playing"; the read prompt (where the staff shows
  the numerals anyway) and the feedback keep the chords. A test checks that for a progression and key the hear
  prompt's text and timeline are the same for every pattern.
- **The reggaeton hint matches the lesson:** kick and snare together play the habanera rhythm, 3+3+2 with an
  extra stroke on the beat (they strike 0, 3, 4, 6).
- **On a phone, a bar too wide is drawn smaller.** At 420 px one bar of the reggaeton beat (and of the 3s-and-2s
  patterns, and the arpeggios) was wider than its box. With `fitBars`, Staff draws it at its own width and scales
  the SVG to the box (to about 85 %). The e2e check of the ch. 14 staves also runs at 420 px. Scaling is only for
  staves nobody clicks, since the layout stays in unscaled pixels.

## 2026-12-18 · M8c review fixes (PR 22)

- **Read prompts draw their staves and timelines again.** The prompt is a flex column that lines its items up at
  the start, so a staff of parts (no fixed width: it measures its box) and a timeline shrank to nothing. They
  now stretch across the prompt and the feedback (`.wide`). This was on main too: `nct.melody` and
  `phrase.forms` showed no staff in read mode. E2E checks every read prompt with parts or a timeline.
- **Prompt part names don't give the answer away.** A drill's prompt says "Chords", "Bass", "Broken chord", and
  "Percussion" for a drum only one pattern uses (the clave, the side stick); the feedback and lessons keep
  "Alberti bass", "Arpeggio", "Chorale", "Clave". A test checks that no label in any read prompt names its
  pattern or appears for one pattern only.
- **"Everything else stays" lists the other elements** from `ELEMENTS`, not by splitting a sentence that has
  commas in it, and separates them with semicolons. Its exact text is tested for every element, both ways round.
- **Rhythm is "accompaniment in quarter/eighth notes"**, not "chords in…": with a thin texture there are no
  chords.
- **The chorale example changes harmony every half bar**, its bass and melody moving (see "M8c decisions").
- **The arpeggio reaches a twelfth**, not a tenth (root, fifth, octave, tenth, twelfth): hint, lesson and comments.
- **The habanera rhythm is the reggaeton kick and snare together**, not the snare alone.
- **The synth lead isn't sent to MIDI out** (the M8c entry said it was): with "MIDI output only" a synth melody
  still sounds from the computer. Said in DECISIONS and the MIDI and audio guides. Changing that would add a
  route for a second instrument; not needed for one drill.
- **The pattern player's staff fits its box**: `Staff`'s `fitBars` puts fewer bars on a line when two don't fit
  (the reggaeton beat was 10 px too wide). E2E checks every staff of every pattern in the ch. 14 lessons.
- **"The elements of music" no longer mentions a "Show what changes" button** its examples don't have.

---

## 2026-12-18 · M8b review fixes (PR 21)

- **Prompts don't say open or closed.** The section's span in a question's timeline gave the answer in "Now
  playing", its tooltip and its label; now only the feedback and lessons say it (`openClosed: false`), and a test
  checks every open-or-closed prompt, read and hear.
- **Chapter 12's one placement question never ends the test.** A wrong answer fails the chapter's lessons, and the
  test goes on to the next chapter. One question is too little to decide the student should stop there.
- **Next stops the sound.** `useDrillSession` stops what's playing and clears `playing`, and ignores a late
  `onStart`, so a new question's timeline (read mode plays nothing by itself) doesn't follow the old sound.
- **A blues chorus with a turnaround is closed**, as the open-and-closed lesson says (after OMT): it closes on I in
  bar 11, and V in bar 12 links back to the top. `explainPopForm` names the quick change and the turnaround, and the
  choruses that have them.
- **The chord chart goes four bars a line**, so a 12-bar chorus is three lines of four (I I I I / IV IV I I / V IV I
  I), not ten bars and two.
- **Wrapped staves have room for their labels.** The gap between systems is 60px (was 30), and a label over a
  stemless or stem-down note is lifted clear of the stave's top line.
- **Elided phrases are both named while they overlap** (a timeline's `nowRows`), and cadence names take the right
  article (`aCadence`: "an imperfect authentic cadence", "an IAC").
- **No double period whose first pair is already a period.** HC IAC HC PAC fits §13.8's rule (phrase 4 above
  all the others) but sounds like a period and then another; the drill asks only for double periods where
  phrase 2 is no more conclusive than phrase 1 (`weakFirstPair`). The classifier keeps the book's rule.
- **No augmented leaps in the bass.** `iac-inverted` went IV–V⁶, F2 up to B2, an augmented 4th; it's now vi–V⁶
  (A–B), with the melody's first note E instead of F to fit vi. `pieceProblems` rejects augmented leaps in the bass,
  and a test builds every opening with every ending in seven keys.
- **More sketches:** a second original tune for AABA (`harbor`), ABAC (`skyline`) and simple verse–chorus
  (`porch-light`), so no form is a single tune.

---

## 2026-12-18 · M8b decisions (phrases in combination, form in popular music: ch. 13 and 12)

Asked and decided by the user (§10b):
- **The playback engine follows the audio clock from `onStart`.** A pure `engine/timeline.ts` holds spans in
  beats with labels (sections, phrases, cadences); the UI works out the current beat each animation frame from
  the time `playTimed`'s `onStart` reports, and highlights the span sounding. No new dependency, nothing in the
  UI touches Tone.js, and it's tested with a fake clock. *Alt:* a `Tone.Draw` callback per span (exact, but ties
  the timeline to Tone.js and needs a second path for MIDI out); a timer per span (drifts on long forms and in a
  throttled tab).
- **The ch. 13 drill names the form, read and hear.** Generated originals of two to four phrases, built from
  original openings and cadential endings, with chosen cadences: name the combination (parallel or contrasting
  period, repeated phrase, phrase group or chain, asymmetrical period, double or repeated period), or name the
  cadence that ends a phrase (PAC, IAC, HC, PC, DC). Wrong answers explain by the cadences and the openings.
  *Alt:* also writing a consequent's ending; a fixed set of hand-written examples.
- **The ch. 12 drill names sections and forms.** Original sketches (sections of chords, a bass and a melody) on
  a timeline. Read: from the timeline, name the form (simple or contrasting verse–chorus, AABA, ABAC, 12-bar
  blues), or say whether a section is open or closed. Hear: one section or the whole sketch plays; name the
  section or the form. Generated from section templates in random keys. *Alt:* the form only; marking where
  each section starts by tapping along.
- **Pop sketches have chords, a bass and a melody.** Each section has a comping pattern, a root bass and a short
  original melody, with the hook in the chorus, so sections sound different even when they share a progression.
  Lessons show them as a timeline of bars with chord symbols, and a melody staff. *Alt:* chords and bass only
  (a simple verse–chorus can't then be told apart by ear); drums too (left for ch. 14's pattern player, M8c).

Made while building (agent):
- **The phrase drill is in major keys only.** The phrases are built from openings and endings written in C major
  and moved to the key; in minor, the raised 7th and the chords' qualities would need their own endings. The
  book's ch. 13 examples are mostly major too. *Alt:* minor versions of each ending (later, if wanted).
- **Form questions use PAC, IAC and HC; PC and DC only in cadence questions.** §13.8 ranks cadences by how
  conclusive they are; a plagal or deceptive ending would make the form depend on where they rank, which the book
  doesn't settle (we rank PC with the IAC and DC with the HC, `conclusiveness`).
- **Part-writing faults are checked within each phrase.** A new phrase starts afresh after a cadence; parallels
  across the join (a PAC's octave to the next opening's) aren't voice leading in the book's sense. Every pair of
  openings and endings passes in seven keys (275 combinations), a few melodies changed to get there.
- **Read mode never asks for a simple verse–chorus form.** With sections numbered and the same chords, it looks
  like one section four times; only the melodies tell verse from chorus, so it's asked by ear and in the
  "simple or contrasting" question, where the sections are named.
- **Hear questions name the form or open/closed, not the section.** The decision above said "name the section";
  what a section *is* (verse, pre-chorus, bridge) depends on the whole song, so the drill asks open or closed for
  one section and the form for the whole. *Alt:* name a section played alone (often ambiguous).
- **A chord chart, not boxes drawn to scale.** Pop sketches show a row of bars with chord symbols under the
  section bands, and a lead sheet (melody with symbols); the timeline is a table screen readers can read, the
  current bar marked (`aria-current`).
- **The blues allows a quick change and a turnaround, not V in bar 10.** Both are in Wikipedia's "Twelve-bar
  blues". Wikipedia does mention V in bar 10: a footnote describes V–V–I in bars 9–11 as the older form, the
  standard one being V–IV–I. The drill keeps to the book's progression (§12.4, V–IV–I) and its two common
  variants, so `isTwelveBarBlues` doesn't accept V in bar 10. (Corrected in the PR 21 review: this said
  Wikipedia doesn't list it.)
- **Ch. 12 gets one placement question in all.** Its five lessons share one drill (`ONE_PER_CHAPTER`: the first
  lesson asks, the others pass with it); ch. 13 one per lesson. The test is 156 questions (budget about 165).
- **Terms.** Sentences use OMT's *presentation* and *continuation* (the book only names the sentence); verse–chorus
  forms are *simple* or *contrasting* after Covach, as the book has it; *period* only when the last cadence is
  more conclusive (§13.3).
- **A long score wraps** (`barsPerSystem`): four phrases of four bars don't fit one line, and a line per phrase
  shows the form at a glance.

---

## 2026-12-17 · M8a follow-up: the bass's range and leaps (PR 20)

- **The bass never goes below C2 and never leaps past an octave.** Dropping one bass note let the next pick the
  octave nearest it, octave 1 included: 52 of 2,100 questions went below C2 (down to A1 and B♭1, as in D minor
  i iv i V: D3 G2 D2 A1), against the rule below, and 4 leapt more than an octave (B3→F♯2). `harmonyBass` now
  chooses each note's octave from those at C2 or above, preferring, in order: room for two accompaniment notes,
  a leap of an octave or less from the last bass note, the nearest. The drill throws away the rare melody whose
  bass still breaks one of these (`bassFits`). Over 2,100 questions: lowest bass C2, biggest leap a minor 7th, no
  chord under two notes; the seeded test checks all three.

---

## 2026-12-17 · M8a follow-up: room for the accompaniment (PR 20)

- **The bass goes down an octave when the chord has no room.** With the accompaniment kept between bass and
  melody, about 10% of generated questions (200 of 2,000) had a chord with no accompaniment notes, where a bass in
  octave 3 sat under a low melody (D major I IV V I, the melody down to C♯4–D4 over D3–A3). `harmonyBass`, given the
  melody, now moves such a bass note down an octave, not below C2, until the chord has at least two notes; a
  pedal point's held tonic drops the same way. The drill and the lessons both build the bass this way, so the bass
  on the staff is the one that plays. Over 2,100 questions no chord has fewer than two notes (the seeded test
  checks it); 303 have a bass note below E2, on ledger lines under the bass staff. *Alt:* move the melody up
  instead (changes the question's range), or allow accompaniment notes below C3.

---

## 2026-12-17 · M8a second review fixes (PR 20)

- **The accompaniment stays between the bass and the melody.** Each chord tone goes in the lowest place above
  both the bass and C3 (close 3rds below C3 were muddy: the 7–6 example's last I sounded E2–G2), and below the
  lowest melody note sounding during the chord (with the bass in octave 3 the chord reached B4–C5 and covered the
  melody in 491 of 2,100 generated questions, and in the neighbour-tones lesson, E4 under F4). A tone with no room
  is left out: over 2,100 generated questions, 2% of chords end up with no accompaniment notes and 5% with one,
  where a low melody sits close over the bass; bass and melody still carry the chord there. The seeded generator
  test and `lessonMelody.test.ts` check the bounds.
- **An augmented 2nd is `odd`, not a leap.** F–G♯ is written as a step but sounds like a minor 3rd; when letters
  and sound disagree either way, no NCT is reached or left by it (*alt:* call it a step, which would make G♯
  between F and A a passing tone; the book's passing and neighbour tones move by step, and an augmented 2nd is
  usually treated as a leap, so neither reading is safe). `describeReading` names it: "reached by an augmented 2nd
  from F4". Write mode rejects G♯4 after F4.

---

## 2026-12-17 · M8a review fixes (PR 20)

**Changed from a user decision, confirmed by the user:** the NCT drill's *hear* mode plays the melody over a short
progression (four chords), not over a held chord as decided in "M8a decisions". Anticipations and suspensions
are defined by a chord change, so over one held chord they can't happen. The types asked are the decided ones
(passing, neighbour, appoggiatura, anticipation, pedal, suspension). *Alt:* a held chord for passing, neighbour,
appoggiatura and pedal, and two chords only for anticipation and suspension. The user kept the short
progression for all six.

From the review:
- **Generated melodies keep part-writing rules against the bass** (`outerVoiceFaults` in `engine/nct.ts`): no
  parallel 5ths or octaves where the chord changes (similar motion only; contrary 5ths and octaves are allowed),
  the leading tone at V→I rises to the tonic (directly or after a held note), no melodic 7ths. A seeded test checks
  1,020 questions. The lesson melodies are checked the same way; three were fixed (non-chord-tones' plain melody is
  now E–C–G–E, the skeleton of the next example; ch. 11's phrase has I–IV in bar 3, not a V⁷→IV retrogression).
- **The accompaniment sits above the bass**: each chord's tones in the octave just above the bass note, so a
  final i never sounds as i⁶₄. Under a suspension or an appoggiatura the chord leaves out the note it resolves to
  (the bass keeps it, for a 9–8).
- **Motion is judged by sound as well as letters.** A diminished 2nd (B♭–A♯) or 3rd (C♯–E♭) is `odd`, which
  reaches or leaves no NCT, so writing A♯4 after B♭4 isn't taken as an incomplete neighbour.
- **Suspensions in the drill are 4–3, 7–6 or 9–8 only.** The lesson keeps the book's note (§10.9) that inverted
  chords give figures like 5–4 or 3–2, and adds its "sometimes 6–5".
- **Lesson wording**: "on weak beats" for beats 2 and 4; the book's seven alterations count augmentation and
  diminution as one (§11.2.3), and the table gives them a row each; lesson 11.3 has a second transformer for
  fragment b.
- **Part names are drawn higher** (26px above the top line, was 16), clear of the treble clef, on every
  multi-part staff (fugues too).

---

## 2026-12-17 · M8a decisions (non-chord tones in a melody, motives: ch. 10–11)

Asked and decided by the user (§10b):
- **The NCT drill names, writes and hears.** Read: a melody over chords with one note marked; which non-chord tone
  is it? Write: given the chords and the chord tones around a gap, write the named NCT ("a lower neighbour", "a 4–3
  suspension"). Hear: a short figure over a held chord, with only the types that are clear by ear (passing,
  neighbor, suspension, appoggiatura, anticipation, pedal). *Alt:* naming only; marking every NCT in a whole
  melody (a much larger entry).
- **The incomplete neighbor is the leftover shape.** The book (10.11) doesn't define it and OMT doesn't cover it.
  NCTs are named by shape: an appoggiatura is reached by leap and left by step, accented; an escape tone is reached
  by step and left by leap the other way. An unaccented note reached by leap and left by step, which neither fits,
  is an incomplete neighbor. The lesson says some books use the term for appoggiaturas and escape tones too.
  *Alt:* an umbrella term, accepted for any appoggiatura or escape tone; the lesson only.
- **Drill melodies are generated; lesson melodies are original.** A drill builds a progression (the existing
  engine), a chord-tone line over it, then puts in NCTs of the tier's kinds, so every answer is known by
  construction and checked by the classifier. Lessons use original melodies, and name the book's examples with
  links. *Alt:* a fixed set of hand-written melodies.
- **The motive drill names and writes.** Read and hear: a motive and an altered version; which alteration
  (inversion, retrograde, augmentation, diminution, intervallic or rhythmic change, ornamentation, extension, or
  only transposed)? Write: the inversion, retrograde, augmentation or diminution of a motive. As in the book,
  inversion is tonal (along the scale) unless called real; retrograde reverses the rhythm as well as the pitches.
  The widget applies each alteration to a motive and plays both. *Alt:* naming only.

Made while building (agent):
- **`melody.ts` split out of `fugue.ts`.** Melodies with rhythm (parsing, staff lines, sound) are now used by
  fugues, NCTs and motives; `fugue.ts` keeps only the fugue rules. `moveToKey` replaces the fugue drill's own
  key move. No behaviour change.
- **"Neighbour" in the UI, `neighbor` in code**, as in M7b.
- **Accent compares a note with the next one.** A note is accented when it starts on a beat, and on a stronger
  one than the note after it (beat 1 > 3 > 2, 4 > the "and"s). The book says accented NCTs fall on the beat;
  comparing with the next onset handles eighths and held notes the same way, so a suspension on a downbeat is
  accented and a passing eighth on an "and" isn't. An eighth on a beat before an eighth on its "and" counts as
  accented; a note on an "and" never does (since the PR 20 review).
- **Labels are OMT's abbreviations** (PT, NT, APP, ET, DN, ANT, PED, SUS with its figure, RET; IN for the
  incomplete neighbour), above the melody; numerals with figures (V⁷, I⁶₄) under the bass.
- **Write uses a subset.** Write leaves out double neighbours (two notes) and pedal points (in the bass). A tier
  asking only for kinds a mode can't use falls back to the mode's own list.
- **Progressions are a fixed short list** per mode (and two for pedal points) rather than the progression
  generator: four chords of two beats leave room for one figure and keep the melodies singable.
- **The write answer is graded by the analyser,** so any note of the right shape is right, not only the one the
  generator placed.
- **Both motive staves share one clef,** chosen for both together, so the shapes can be compared by eye.
- **Lessons 11.4 and 11.5 (phrases, subphrases) use the motive drill** for their try-it; phrases get their own
  drill with periods in M8b (ch. 13).
- **Placement now has 148 questions** (budget ≤ 165).

---

## 2026-12-17 · M8 decisions (analysis and form, ch. 10–15 and 24–25)

Asked and decided by the user (§10b):
- **Four parts, one version.** M8a: ch. 10–11 (non-chord tones in a melody; motives and their transformations).
  M8b: ch. 13 and 12 (phrases and periods; forms in popular music), which builds the annotated playback engine
  (a timeline of labels over a score, followed during playback). M8c: ch. 14–15 (accompaniment textures, the
  clave and pattern player; contrast between sections). M8d: ch. 24–25 (binary, ternary, sonata, rondo). One
  version (0.9.0) and tag, after M8d. *Alt:* three parts (ch. 12–15 in one, about 23 lessons); the playback
  engine first, with the form chapters.
- **Form examples: originals, plus timelines of named works.** Phrases, periods, binary and ternary forms get
  short original pieces, complete, playable and annotated. Sonata and rondo, too long to write out, get annotated
  timelines of named public-domain works (bar numbers, themes, keys), linked to the score on IMSLP and to a
  recording; themes may be quoted briefly. No new dependency. *Alt:* whole works from CC0/public-domain encodings
  (OpenScore, Mutopia), needing a MusicXML parser and a licence check per file; originals only (miniature
  sonatas and rondos).
- **Pop music: original sketches, real songs named.** The pop-music chapters (12, 14, 15) use short originals in
  each form or pattern (a verse–chorus song as sections and chords, a 12-bar blues, AABA, Alberti bass, son clave,
  reggae offbeats) that play in the app. Real songs are named and described in words, with links, never
  transcribed. *Alt:* real songs described only, with only ch. 14's patterns playable.
- **Placement: mixed, budget about 165.** One question per lesson in ch. 10, 11 and 13, whose answers can be
  checked from notation; one per chapter in ch. 12, 14, 15, 24 and 25, which are mostly listening and analysis.
  *Alt:* one per lesson everywhere (about 185); one per chapter (about 140).

---

## 2026-12-17 · M7d decisions (invention expositions, fugue analysis)

Asked and decided by the user (§10b):
- **The invention exposition widget builds and plays; you don't write it.** Pick a theme (several given, major
  and minor) and the widget lays out the book's four-bar plan (§30.7): the theme, the bass an octave lower, both
  up a 5th, then the tonic, I–I–V–V–I, with the bar's harmony held in the other voice. The book's adjustments
  can be turned on and off to hear why they're needed. *Alt:* a quiz mode placing each statement; writing both
  parts freely (needs two-part free-rhythm entry and a checker the book doesn't define).
- **The answer drill names and writes.** Read and hear: is this answer real or tonal? Write: given a subject,
  write its answer (the melodic-dictation entry, pitches and rhythm). *Alt:* naming only; writing only.
- **Subjects are original; Bach is named and linked.** The drill's subjects and the widget's themes are written
  for the app, and the engine works out each answer by the usual rule (in the subject's head 5̂ is answered by
  1̂, otherwise up a 5th), checked by tests. The lessons describe Bach's C minor fugue (BWV 847, the book's
  example) and the inventions in C and E minor in words with links, and quote only short Bach openings, marked
  for the user to check in review. *Alt:* Bach's subjects with his answers (a small fixed set, transcribed from
  memory: none could be checked against a readable score); originals only.

Made while building (not asked; reversible):
- **The tonal-answer rule.** The book (§30.8) and Wikipedia only describe the first notes ("answered by the tonic
  instead of the supertonic"). The engine uses the usual textbook form: the head is the subject's opening on 1̂
  and 5̂ (the key's own), with step-neighbours that come back (C–B–C), up to the first other note; each 5̂ in it
  is answered by 1̂ (up a 4th), everything else up a 5th. Subjects that modulate to the dominant, which need the
  answer to come back, aren't covered; the original subjects don't. Every subject's answer is pinned in a test.
- **The exposition's adjustments, as built.** §30.7 names three: the theme's contour from V back to I (bars
  4–5), a theme landing on 3̂ (the bass's first note of bar 3 should be 5̂), and ↑6̂/↑7̂ in minor. The first two are
  the same change at two places, the bass's landing note under a new harmony, so they are one switch (5̂ under V
  in bar 3, 1̂ at bar 5); the raised notes are the other. The voice without the theme holds the note its
  statement landed on, instead of a counterpoint, so the plan is easy to hear (the lesson says so).
- **The theme moves up a 5th along the scale**, not by exact interval: the exposition stays in the home key, over
  V (in C major, F stays F). In minor the scale for those bars is melodic minor going up when `raised` is on.
- **The d minor theme lands on 5̂.** Landing on 3̂ (F) left the upper voice on C♯ in bar 4 and the closing 3̂ (F)
  a diminished 4th above it. A test checks every theme's upper voice for augmented and diminished leaps.
- **Lesson 30.7's try-it is the answer drill by ear** (hearing a theme come back a 5th up): there is no drill on
  inventions, and every lesson needs one. In the placement test both lessons ask a real-or-tonal question, 132
  questions in all (budget 135).
- **Part names no longer collide with a high first note**: the first bar's notes start after the longest name
  (also in the counterpoint staves, whose first bar moves a little to the right).
- **The answer drill marks a tonal answer's changed notes** with the `expected` mark (screen readers say
  "expected").

---

## 2026-12-17 · M7d review fixes (PR 19)

Asked by the user in review:
- **Lesson 30.8's "Your turn" hides the answer.** `<FugueAnswer quiz />` shows the subject alone (and plays it
  alone) until "Show the answer" brings in the answer staff, the explanation and the caption, which gives the
  answer away too. The staff's spoken label says only "A fugue subject in e minor" until then.
- **The answer drill moves subjects to other keys of their mode** (`maxKeyAccidentals`, as the counterpoint
  drills move their cantus firmi): to the tonic in the octave nearest the subject's own, by exact interval, so
  every note keeps its degree and the answer follows the same rule (a seeded test checks the moved answer is the
  old one moved, note for note, with the same changed notes). A key where the subject or its answer would need a
  double sharp or flat is skipped (c♯ minor's answer needs F𝄪). Tiers: major and minor subjects up to three
  sharps or flats, any subject up to four. Read and hear now have over 15 questions a tier, not five; the pinned
  answers stay, in each subject's own key. *Alt:* moving the subjects by octave as well, or to any key.
- **Bach's example starts with the score's eighth rest** (`r/8` before C5/16), so the sixteenths are beamed in the
  second half of the first beat, as in BWV 847.

Found while making them:
- **A staff of separate parts can stop part-way through a beat.** With the rest, the Bach excerpt is 2½ beats
  long, and VexFlow refused a voice of 2.5 quarter beats ("The staff couldn't be drawn"). `renderLines` now counts
  a bar's voice in sixteenths. A render test covers it, and the lesson's e2e test checks the excerpt is drawn.

---

## 2026-12-17 · M7c review fixes

From the user's review of PR 18. The book's pages were read again for this (§30.3–30.5).
- **Third species allows a dissonant neighbour tone** on a weak beat: approached by step and left by step back to
  the note before (C5–B4–C5 over A4, as in lesson 30.6's florid example, bar 7). The book (§30.4) names only
  passing tones and the cambiata, but lesson 30.4 teaches the neighbour, as most counterpoint texts do. Second
  species still allows passing tones only (§30.3 rule 3). The rule is now named "Weak-beat dissonance that isn't
  allowed", and its message says which kinds each species allows.
- **The 7̂–5̂–6̂–7̂ cadence below the c.f. uses the raised 7th on both quarters.** A raised 7th on the bar's first
  quarter may turn away and come back on its last quarter (third species only) instead of rising at once to the
  final. The solver now never puts the natural 7th there, so a model answer doesn't have ♮7̂ and ♯7̂ in one bar.
  **♭6̂–♯7̂ stays an error** (an augmented 2nd, a leap the line may not make): in aeolian and minor the formula
  takes the raised 6th (A aeolian: G♯–E–F♯–G♯–A), which was already allowed, and the leap's message now says to
  raise the 6th. In dorian and mixolydian 6̂ is already a whole step below ♯7̂. *Alt:* allow the augmented 2nd at
  this cadence; rejected, no rule of the chapter allows an augmented melodic interval, and nothing needs it.
- **Lesson 30.2's "below the c.f." sentence was wrong.** Every c.f. here ends 2̂–1̂, so the counterpoint has the
  leading tone both above and below; only the intervals change (6th to octave above; 3rd to unison, or 10th to
  octave, below).
- **Third species: no check of 5ths and octaves on successive downbeats; the lesson changed.** The book's §30.4
  has no such rule, only the one for every species: a perfect consonance on a downbeat is approached by contrary
  motion (from the last quarter before it), which the checker applies. Lesson 30.4 said parallels apply "from
  strong beat to strong beat"; it now says what the book and checker do. *Alt:* check them as in second species;
  not in the book, and three quarters between downbeats break them up more than one half note does.
- **Second species keeps its exception; the lesson states it.** §30.3 rule 5: avoid 8ves on consecutive downbeats,
  and 5ths "unless there is the leap of a 4th" after the first. The checker already allowed 5ths after a leap of a
  4th or more; lesson 30.3's rule 4 now says so.
- **Fourth species: no parallels check.** §30.5 says nothing about 5ths or octaves, on the weak beats or
  otherwise: a consonant tied note is a syncopation that "can be left in any manner". Lesson 30.5's example keeps
  its 6–5, 6–5 (C5 over F4, then B4 over E4, on the weak beats of bars 2 and 3). Other texts differ on 5ths on
  successive weak beats behind a chain of syncopations; if a stricter rule is wanted, it would be a new check
  (and the lesson's example would change). *Alt:* a warning for 5ths or 8ves on successive weak beats.

---

## 2026-12-17 · M7c decisions (species counterpoint; follow-ups from the M7a/M7b reviews)

Asked and decided by the user (§10b):
- **Chapter 30 ships in two parts.** M7c: the five review follow-ups below and species counterpoint (30.1–30.6:
  checker, entry, drills, lessons). M7d: invention expositions and fugue analysis (30.7–30.8). One version
  (0.8.0) and tag, after M7d. *Alt:* one PR for all of ch. 30; the follow-ups in a PR of their own first.
- **Species counterpoint has a fixed rhythm per species.** You enter pitches only; the species gives the rhythm
  (second: two half notes a bar, third: four quarters, fourth: tied half notes after a half rest). Fifth
  species (free rhythm) is shown in examples only. *Alt:* free rhythm entry in two voices (twice the UI work);
  first species only as writing.
- **Cantus firmi: Fux's and a few original ones.** Fux's modal cantus firmi (*Gradus ad Parnassum*, 1725, public
  domain) and some written for the app in major and minor, transposed for variety, above or below the
  counterpoint. *Alt:* a cantus firmus generator as well; original ones only.
- **Invention and fugue (M7d): lessons and an answer drill.** Short examples (Bach subjects, public domain), a
  widget that lays a theme out in the I–I–V–V–I exposition plan, and a drill on real and tonal answers; the
  annotated playback of a whole fugue waits for M8. *Alt:* lessons only; a labelled timeline of a whole fugue
  now.

Made while building species counterpoint (not asked; reversible):
- **The rules are the book's (§30.2–30.5), with three small additions.** In third species below a phrygian c.f., the
  bar before the last may also run 4̂–5̂–6̂–7̂ (D–E–F–G under E phrygian's F): the book's formulas for "below" all
  need a raised 7̂, which phrygian doesn't have, and without it no counterpoint below Fux's E c.f. can be written.
  Two warnings come from the rules of melody (§26.5) and common practice, not ch. 30: a leap larger than a 4th not
  followed by a step back, and crossed voices. Warnings never fail an answer.
- **Raised notes.** In the church modes the raised 7th (and in aeolian the raised 6th on the way up to it) is allowed
  only in the last two bars, where the cadence needs it; in the original minor-key c.f.s anywhere, as in a minor
  key. A raised 7th must rise to the final, a raised 6th to the raised 7th.
- **Starts and ends**: an octave or unison (the book's first-species rule), in every species.
- **Fourth species is written above the c.f. only** (the book's examples and rules are for that case).
- **Fifth species is shown, not checked.** One original florid example (the book's is Lassus); its downbeats and bar
  lengths are tested, not the full rules.
- **Cantus firmi.** Fux's six, at the pitches of Open Music Theory 2e's transcription ("Gradus ad Parnassum
  Exercises", CC BY-SA 4.0; the melodies are public domain, the credit is for the transcription). Six originals in
  major and minor; the C major one was rewritten during development (its first version forced a descent that no
  fourth-species line could follow). The drills move a c.f. to another final with the mode kept, up to two sharps
  or flats (`maxKeyAccidentals`), in their second tier.
- **Entry: one note per slot.** A letter or played key writes the next note (the selected slot while it's empty,
  else the one after it); clicks, arrows and accidentals work as on every staff. A played chord writes its top
  note above the c.f., its lowest below it.
- **The two-part staff draws each bar as its own stave**, sized by its busiest part and stretched to fill; a staff
  too long for its box scrolls sideways. Formatting each part as one long voice gave the last bar half the width.
- **Model solutions are found by a search** (depth-first with random restarts) and kept, four per exercise, each
  from its own fixed seed, so a seed still always gives the same question. Search times have a long tail, so a
  search restarts early (after 300 nodes, up to 40 tries), and a note that breaks a rule on its own (a strong-beat
  dissonance, a repeated note, a leap) is ruled out before the full check: over every c.f., species and side the
  median is 3 ms and the slowest 0.6 s (it was 2.6 s). The drills' smoke test keeps a 30 s budget per drill
  (third species takes ~5 s alone; the pre-push run, all files at once, went past an earlier 30 s).
- **Placement**: chapter 30 has one question per lesson (`ONE_QUESTION`), 130 questions in all (the budget is
  135). Its "find the error" questions are multiple choice, so counterpoint counts for placement.

Follow-ups from the reviews of PRs 16–17 (asked for by the user):
- **A played chord replaces a column only when it holds its notes.** Four-part entry matched a played chord with
  the column by note name, so C3 and G3 entered one at a time, then E4 C5 G5 played together, became "– E4 C5
  G5". Now a played chord is added to the column when it fits; else it replaces the column if it holds each of
  its notes at the same pitch, or an octave away in the same voice (by register), else it starts a new column.
  Columns laid out in advance (a drill's given bass, a lesson's preset columns: any before the last) still take
  the chord played on them, as decided in the M7a review. *Alt:* replace laid-out columns only when they hold
  the notes too; rejected, a drill's given bass is meant to be played over, bass and all.
- **"Find the error" always offers the answer's look-alike.** A hidden-5th warning in the faulty passage took
  both parallel 5ths and parallel octaves out of the wrong choices, so in about 3% of parallels questions only
  one parallels option was left. Each error now has a partner that is always offered (parallel 5ths and
  octaves, doubled leading tone and doubled 7th, unresolved leading tone and unresolved 7th). Choices a warning
  makes look half right are offered last rather than never, and a choice is dropped only when that rule is
  also an error in the passage. A seeded test over every tier of the three "find the error" drills checks it.
- **E minor i – V/III – V⁶₅ – i⁶ hasn't changed.** It voices E3 E4 G4 B4 | D3 F♯4 A4 D5 | D♯3 F♯4 A4 B4 | G3 E4 G4
  B4 in 0.7.0, at the M7a merge and now, with and without a top note asked for. Its one checker error comes
  from the progression, not the voicing: V⁶₅ puts the leading tone in the bass and i⁶ wants G there, so D♯
  can't rise. Pinned as a regression case in `voicing.test.ts`.
- **Model answers avoid a wide tenor–bass spacing.** The voicer charges 30 for a tenor more than a 12th above
  the bass (the checker's `bassSpacing` warning): more than any doubling preference, less than a rule. Model
  answers in `voice-leading.chromatic`, 300 seeded questions per tier, with any warning before → after: 8 → 0,
  27 → 0, 20 → 0 (all spacing).
- **A root-position major or minor triad prefers its root doubled to its 5th.** The voicer charged 1 for a
  doubled 5th, less than the soprano's preference for its middle height, so i in F minor before N⁶ came out as
  F2 C4 A♭4 C5 (a doubling warning). A doubled 5th now costs 6 in root position (a doubled 3rd 8).

  With both changes, the other four-part drills' model answers lost their warnings too: `voice-leading.errors`
  18/0/38 → 0, `voice-leading.realize` 25/13/107 → 0 (all doubling), `voice-leading.sevenths` 0/144/49 → 0/72/7.
  What's left in the sevenths drill: V⁴₃ – I⁶ doubles the 3rd of I⁶ (the strict resolution: the bass rises to
  3̂ and the 7th falls to it; the checker's doubling advice doesn't allow for that) and a bass that leaps down a
  7th to V (the voicer has no cost for a 7th leap). Not changed here; noted for a later review.

---

## 2026-12-17 · M7b review fixes

From the user's review of PR 17:
- **An NCT follows its chord tone.** In four-part entry an NCT is kept only while its voice holds the same note,
  spelling included: moving a note by step or octave, an accidental, respelling, a played chord that gives the
  voice another note, or a re-sort by register takes the NCT away. Moving a note to another voice (Shift+1–4,
  a swap) moves its NCT with it. Before, an NCT stayed on the voice whatever happened to its note, and could
  end up beside a note it didn't fit. *Alt:* re-check and keep an NCT that still fits the new note; rejected,
  a pitch picked for one note shouldn't silently stay for another.
- **"Not a non-chord tone" is planted mid-passage.** An on-beat NCT in the first chord, or an after-beat one in
  the last, has no note on one side, so it is no kind of NCT whatever its pitch, and the question gave itself
  away. The read drill no longer plants there, uses the first and last chords only when nothing in between
  breaks the rule, and also tries notes a 3rd from the chord tone (not chord tones themselves): approached and
  left by leap, or left by leap the wrong way. Tested: none of 120 such plants across the tiers were at an edge
  (the bar is under 10%).
- **The alto's and tenor's beams stay apart.** When both split the same beat into eighths, the alto's
  down-stemmed beam and the tenor's up-stemmed beam both go into the space between the staves; with full stems
  they crossed and read as one group of four. Both now get flat beams on shorter stems (as long as there's room,
  at most the usual 3½ spaces, at least about one space past the notehead), the alto's above the tenor's. Stem
  directions don't change. A renderer test draws real VexFlow into jsdom (its heights are right without text
  metrics) and checks the beams' positions.
- **Lesson 28.3's table** lists the escape tone under "rises a step" too, as the menu offers it both ways.
- **CHANGELOG and README** describe chapters 28–29; the README's work-in-progress note was still at milestone 5.

---

## 2026-12-17 · M7b decisions (non-chord tones, chromatic voice leading)

Asked and decided by the user (§10b):
- **Non-chord tones are "picked and placed".** A voice may split its beat into two eighths: its chord tone and a
  non-chord tone, before it (on the beat: suspension, retardation, appoggiatura) or after it (passing,
  chromatic passing, neighbour, anticipation, escape). The staff draws and the checker reads them; in the
  four-part entry you select a note and choose from the NCTs that fit it, and the app writes the pitch. The
  embellish drill gives every note and asks for NCTs. *Alt:* free rhythm entry in four parts (biggest UI job,
  probably two PRs); read-only NCTs (examples and find-the-error, no writing).
- **Original examples, not Bach excerpts.** Lesson 28.1 names the chorales the book shows; every example is
  written for the point it makes and passes the checker. *Alt:* hand-encoded chorale excerpts (transcription
  risk, and real Bach sometimes breaks the checker's rules).
- **The placement test's budget goes to 135 questions**, with one question per lesson in chapters 28–29 (124 now).
  *Alt:* one question per chapter for 28–29 (coarser placement); leave 28–29 out of placement.

Settled while building it (not asked):
- **The chord tones stay the voices.** An NCT is an `Embellishment` beside a voice's chord tone, so every chord
  rule (doubling, spacing, resolution) reads the chord as before, and only `checkEmbellishments` reads the eighths:
  each NCT must be one of the kinds, two at once must make a 3rd, 5th, 6th or octave with each other (book §28.3),
  and an NCT may not make parallel 5ths or octaves, a crossing or an augmented step (§28.2). Parallels between
  chord tones on successive beats stay errors with an NCT between them. *Alt:* a free list of notes per voice,
  with the chord tones guessed (ambiguous: a suspension's first note isn't in the chord).
- **The kind is worked out, not stored** (`classifyNct`): from the note the voice sang before and the one it
  sings next. The menu offers a kind only where its pitch fits, spelled by the key (in minor, the raised 6̂ and
  7̂ when the line rises; a lower neighbour of 1̂ is the leading tone). The **double neighbour** isn't offered:
  it needs three notes in a beat. An escape tone may go either way (the book lists it under a falling step).
- **New rules** (from book ch. 29): `chromaticTendency` (error): the Neapolitan's ♭2̂ doesn't rise; an augmented
  sixth's ♯4̂ rises to 5̂ (or falls to ♮4̂, the 7th of V7) and ♭6̂ falls to 5̂ when the next chord has 5̂.
  `mixtureSixth` (warning, the book's "whenever possible"): a borrowed ♭6̂ falls by step when the next chord has
  a note a step below. N⁶ that doesn't double its bass gets a doubling warning; augmented sixths get no doubling
  advice (the It⁺⁶ doubles 1̂, which read as "its 3rd" before). The voicing follows: ♭2̂ never rises in any voice,
  and ♭6̂ of a borrowed chord prefers to fall. `nonChordTone` and `nctClash` (errors) are the NCT rules.
- **Sound with NCTs** uses the timed player (`choraleSound`): each voice its own line, a held suspension not struck
  again. Without NCTs, chorales play as before.
- **Drills:** `voice-leading.ncts` (`embellish` generator: write with the notes locked; read, the four NCT errors
  always offered) and `voice-leading.chromatic` (the four-part generator with chromatic progressions;
  `chromaticTendency` can be planted). The NCT menu is also in the Sandbox's checker and in chapter 28's
  `PartWriting` (`ncts`).
- **Further reading for ch. 28:** OMT 2e §4.4 "Embellishing Tones" and Mount §2.5 "Nonharmonic Tones" (checked
  2026-12-17); Music Theory 21c has no page found for them. Chapter 29's lessons reuse the chromatic-chord topics.

---

## 2026-12-15 · M7 decisions (voice-leading checker)

Asked and decided by the user (§10b):
- **M7 ships in three parts.** M7a: four-part (SATB) entry, the rule checker, chapters 26–27 (triads, seventh
  chords) and the voicing fixes logged in PLAN M7. M7b: chapters 28–29 (non-chord tones, chromatic chords). M7c:
  chapter 30 (species counterpoint, invention, fugue). One version (0.8.0) and tag, after M7c. *Alt:* two parts
  (ch. 26–29, then ch. 30); one PR.
- **Voices are assigned by register, with an override.** In the four-part staff the lowest note is the bass,
  then tenor, alto, soprano, so a chord played on the KeyStep is entered at once; a selected note can be moved
  to another voice, so crossing can be written (and flagged). Drawn as in a chorale: S and A on the treble
  staff, T and B on the bass, stems up for S and T, down for A and B. *Alt:* register only (crossing could never
  be written); four one-line entries (slow, and no playing a chord in).
- **Drills: realize, find the error, play it in, hear the error.** Realize a Roman-numeral progression in four
  parts (graded by the checker, not against one answer); find and name the one mistake in a four-part
  progression; play each chord in as four voices; hear which of two versions has parallel 5ths or octaves.
- **The checker has errors and warnings.** Errors fail an answer (parallel and contrary 5ths and octaves,
  crossing, spacing, range, a doubled leading tone, an unresolved 7th or outer-voice leading tone); warnings are
  style advice that doesn't (hidden 5ths and octaves, large leaps, overlap, doubling choices). Each chapter
  turns on the rules it has taught. *Alt:* every rule an error; warnings only (drills ungraded).

Settled while building it (not asked):
- **Rule sources.** The book (§26–27) for parallels, melody, spacing between the upper voices, doubling, six-four
  chords, sevenths and V7–I. Its voice ranges are only in a figure, so the ranges come from Open Music Theory §1.19
  (S C4–G5, A G3–D5, T C3–G4), with the bass down to **E2** instead of OMT's F2: Bach's chorales and most textbooks
  go to E2, and so did several lesson examples. OMT also gives the tenor–bass limit (a 12th), kept as a warning
  since the book sets none. Hidden 5ths and octaves (outer voices, soprano leaping), overlap and d5→P5 with the bass
  aren't in either source's harmony chapters; they follow common textbook practice and are warnings.
- **What counts as an error:** range, upper-voice spacing, crossing, parallel or contrary 5ths and octaves (and
  unisons), an augmented melodic interval, a note outside the chord, a missing root, 3rd or 7th, a doubled leading
  tone or 7th, an unresolved 7th, a leading tone in the bass or soprano that doesn't rise. Warnings: tenor–bass
  spacing, overlap, hidden 5ths and octaves, d5→P5, leaps of a 7th or more than an octave, a missing 5th in an
  inversion, doubling choices, a leading tone in an inner voice that neither rises nor falls to 5̂, a six-four
  chord that is none of the four kinds.
- **Exceptions the book allows:** a chromatic half step in one voice (G→G♯) isn't an augmented interval; the 7th of
  V⁴₃ may rise with the bass into I⁶ (§27.1); a 7th may be held into the next chord (ii7 into I⁶₄); the leading tone
  may be held when the next chord contains it (V–Imaj7, V–iii); vi after V may double its 3rd (§26.7).
- **Lesson examples must pass the checker** with no errors (warnings allowed), except the pop planing lessons
  (§9.6). Twelve M6 examples had real errors and were revoiced: a doubled leading tone in V⁶ and vii°, a ii7 whose
  7th rose, a leading tone in the soprano of V–vi falling to 6̂, augmented 4ths in the bass (IV–vii°), tenors above
  G4. Two enharmonic labels in 23.3 were also corrected earlier (M6c review).
- **`voiceProgression` searches every arrangement for every caller** (until now, only with tendencies), so its
  doubling and resolution rules apply everywhere: the six-four drill's V⁶ and the borrowed-chord drill's vii° no
  longer double the leading tone. Its tenor stays at or below G4 and its alto at or below D5; its bass may go up to
  A3 (was G3), so IV–vii° in E♭ can leap down a diminished 5th instead of up an augmented 4th. V–VI in minor with ♭6̂
  forced on top has no clean voicing; no caller asks for it.
- **The drills** (`generators/voiceLeading.ts`). *Realize* and *play it in* share one answer kind, `satb`
  (SatbEntry), and are graded by chord, bass and spelling (played notes are respelled as the chord spells them)
  plus "no checker errors"; the app's own voicing is shown as one good answer. *Find the error* moves one upper
  voice of a correct voicing to another chord tone and keeps the moves that break exactly one rule from the tier's
  list; the choices are rule names. *Hear the error* plays the progression twice (a rest between), once with
  parallels planted the same way. Tiers follow the book's order: parallels first, then doubling and the leading
  tone, then spacing, crossing and minor; chapter 27's drill turns on the seventh-chord rules.
- **Entering over a given bass.** A chord played together now fills the first column with room: added to the notes
  there when it fits (the upper voices over a given bass), or replacing them when it holds them already (the whole
  chord played) or when later columns exist; otherwise it starts a new column as before.
- **Lessons: one per section, 14 in all.** 26.1 and 26.2 share a lesson, and so do 26.4 and 26.5, and 27.4 and
  27.5 (each pair is short). The four-part examples are written with `satb` (chorale stems) and, where they show a
  mistake, `wrong="2S 3S"`; the lesson test parses their numerals, checks that the notes spell them, that correct
  examples break no rule, and that every marked note is part of an error the checker finds.
- **No book fixtures for ch. 26–27.** Every practice exercise and answer in §26.13, §27.6 and Appendix A is an
  image (part-writing on a staff), with no text to check against. The checker's own tests and the lesson examples
  stand in for them.

Asked while building it:
- **Placement covers ch. 26–27, one question per lesson, budget raised to 120** (was 105; 117 questions now,
  under twenty minutes for someone who knows everything). *Alt:* one question per chapter; leave the
  voice-leading chapters out of placement.

---

## 2026-12-17 · M7a review fixes

From the user's review of PR 16:
- **The voicing search is cheaper, with the same results.** CI's unit job timed out (the cadence tests and a
  targeted-drill test) once every caller searched every arrangement. Now each chord's candidate voicings are
  built once and cached; a candidate's tendency tones (what must fall, rise, not rise chromatically) are worked
  out once, not per pair; the transition cost runs in plain loops; a previous candidate that can't win (its cost
  already 2 above the best found, 2 being the largest bonus) is skipped; and recent results are memoized (500,
  copies handed out). Every drill's sound and staff were compared before and after: identical. The slow tests
  went from 0.6–0.85 s to 0.03–0.12 s locally. *Alt:* raise the test timeout; rejected, the cost was real.
- **Undo puts notes back where they would have gone.** Undo and redo restored the last column as the current
  one, so with a given bass the next chord went to the end. The snapshot now keeps the current column.
- **Clear keeps a drill's given bass.** `SatbEntry keepGiven` (set by the drill) makes Clear go back to the given
  notes; elsewhere Clear empties the staff as before.
- **A whole chord on the last given column replaces it**, as on earlier ones: a played chord replaces a column
  when it holds that column's notes in any octave (by pitch class), or the column was given.
- **vii°⁷ and viiø⁷ are told apart** in lesson 27.4: in vii°⁷ the 3rd and 7th are a diminished 5th (falling makes
  unequal 5ths), in viiø⁷ a perfect 5th (falling makes parallel 5ths, an error, now shown marked). With the 7th
  below, they're a 4th.
- **Lesson 27.1** no longer says the checker warns about V⁴₃–I⁶'s unequal 5ths: it checks d5→P5 only with the
  bass (the rule is unchanged).
- **Lesson 27.1's V⁴₃ example** names the B–F pair as alto and soprano (it said tenor).
- **Lesson 26.10's** wrong ii⁶ has its 5th only above its root, and the fixed one is really revoiced (A below
  both D's).
- **The leading tone may fall a chromatic half step to the next chord's 7th** (V7/V–V7, V⁶₅/V–V⁴₂): the line
  moves on to the next tendency tone. Tested in the soprano and the bass.
- **Find the error doesn't offer an error a warning resembles.** If the passage has a warning that looks like a
  wrong choice (a leading tone falling in an inner voice and "unresolved leading tone"; likewise overlap and
  crossing, hidden or unequal 5ths and parallels, wide bass spacing and spacing, a missing 5th and a missing
  member, a doubling and a doubled leading tone or 7th), that choice isn't offered. Tested over 300 questions.
- **Warnings have their own mark**, `warning`: amber (`--color-warning`), read out as "warning". They were grey
  and read as "expected".

---

## 2026-12-15 · M6c review fixes

From the user's review of PR 15:
- **Modulation drills never repeat an option.** The closely-related-keys question could list the parallel key
  twice (once as the parallel key, once among the distant keys); the enharmonic new-key question could offer
  D♯ minor and E♭ minor together. Distant keys now leave out the parallel key, and new-key options are unique by
  sound. A test checks every modulation drill, mode and tier over 100 seeds.
- **Key relations use key numerals, not secondary-chord numerals.** `keyRelation` named C→D "V/V" and A minor→A
  major "V/iv" (it read the new tonic triad as a chord). It now gives the new tonic's degree, altered and cased by
  mode: II, I, ♭II, ♯IV. *Alt:* keep the chord reading where one exists; rejected, a key is not a chord.
  With plain degrees, the names matched keys they weren't meant for (C→B major was "the subtonic", C→E and C→A
  major "the mediant" and "the submediant"), so the supertonic, mediant, submediant and subtonic names are only
  given to closely related keys; any other key is "a distant key" (so A minor→B minor, ii, is distant). The
  relative, parallel, dominant and subdominant names are kept for every key.
- **A pivot spelled the same in both keys has the same bass.** `vi=ii6` is an error ("write the same inversion in
  both keys"); lesson 22.2's pivot is `vi⁶=G: ii⁶`. Enharmonic pivots are still checked by sound only, but the
  lesson labels give each reading its own inversion (`vii°⁶₅=E♭: vii°⁷`, `V⁺⁶=E: V⁺`, `V⁺⁶₄=A♭: V⁺`).
- **The 7th of V⁷ falls by step in the ch. 22–23 examples.** Nine examples let it rise into I; they were revoiced
  by hand, changing as few notes as possible. `lessonVoiceLeading.test.ts` now parses the ch. 22–23 labels and
  checks the chord, the bass and the 7th (augmented sixths, whose ♯4̂ rises, are left out). The engine's own
  voicing still lets the 7th rise: logged for M7 in PLAN.
- **A removed chord never leaves an unreadable pivot.** When no chord of a pivot's old key is left before it,
  `formatProgression` drops the old reading (`A: ii V7 I`), so removing the first chord of a finder modulation in
  any Sandbox key still parses. Tested over finder modulations and five Sandbox keys.
- **Lesson 23.3:** a lowered note of a diminished seventh becomes the *root* of a dominant seventh (B→B♭ gives
  B♭⁷, V⁷ of E♭), not its 7th; the paragraph was rewritten with all four.

## 2026-12-15 · M6c decisions (modulation, enharmonic modulation, pivot-chord finder)

Asked and decided by the user (§10b):
- **The pivot-chord finder shows diatonic and chromatic pivots.** Pick two keys: every chord with a name in both,
  diatonic pivots first, then chromatic ones (secondary, borrowed, Neapolitan) and, for chapter 23, enharmonic
  ones (Ger+6 ↔ V7, a diminished seventh respelled), each with both numerals and a short voiced modulation to
  play. *Alt:* diatonic pivots only; two widgets (a diatonic finder and an enharmonic respeller).
- **Drills: new key, pivot and ear.** Read: a modulating progression on the grand staff → the new key; the pivot
  chord and its two numerals. Hear: a cadence, then a modulating progression → where it went. Plus closely
  related keys. *Alt:* read only; read now and the ear drill in M10.
- **The progression builder accepts key changes**, typed (`C: I vi ii G: ii V7 I`, a pivot as `vi=ii`) and sent
  from the pivot finder; voiced and played across the change. *Alt:* the builder stays in one key.
- **Enharmonic modulation: the book's scope plus the augmented triad.** V7 ↔ Ger+6, the fully diminished
  seventh into four keys (book §23.2–23.3), and the augmented triad's three respellings (common in other
  textbooks; credited to the source used). *Alt:* the book's scope only.

Settled while building it (not asked):
- **Pivot syntax: the new key's label, then old=new** (`C: I G: vi=ii V7 I`), as the book's pivot bracket reads
  (the old numeral above, the new key's below). The two readings must have the same pitch classes, so an
  enharmonic pivot (`Ger+6=V7`) is written the same way; the chord is spelled in the new key. (After review: a
  pivot spelled the same in both keys must have the same bass too.) Labels are upper
  case for major, lower case for minor (`f♯:`), as the book writes keys.
- **A progression that changes key labels its first chord too** when the builder rewrites it, so removing or
  adding chords never moves its first part into the Sandbox key. A progression in one key is written as before.
- **The flowchart check across a change of key:** across a pivot it reads the step into the pivot in the old key;
  across a direct change (no pivot) it isn't checked. The palette and played chords use the last chord's key.
- **The pivot list keeps secondary dominants that are secondary in both keys** (V7/ii in C = V7/V in G, book
  §22.6.1), listed last among the chromatic pivots, and **leaves out secondary leading-tone chords in both keys**:
  with every respelling of every diminished chord, they made the list three times as long and none is a pivot
  the book shows. Within each kind, pre-dominants of the new key come first (book §22.4.2), then
  tonic-function chords, then dominants; plain triads before sevenths and diminished chords. Each chord is read
  in the old key in its plainest spelling (diatonic, then the old key's own V+ or vii°7).
- **An augmented triad on 5̂ is named V+** (a new last reading in `romanNumeral`), so V+ in C = V+ in E and A♭.
- **Pivot labels stack on two lines** under the staff ("vi" over "G: ii"); in lesson MDX they are written
  `labels="C: I|vi=G: ii|V⁷|I"`.

---

## 2026-12-14 · M6b decisions (mixture, Neapolitan, augmented sixths, melodic dictation)

Asked and decided by the user (§10b):
- **Placement: one question per lesson for chapters 19–23 too, budget 105.** About 92 questions after M6b and
  about 100 after M6c (16–17 minutes for someone who knows everything). *Alt:* one question per chapter for 19–23
  (cap 85; a whole chapter marked known or not by one answer); one per lesson but a chapter's questions stop after
  two misses (shorter for beginners, a new rule in the placement runner).
- **Melodic dictation is one drill with pitch-then-rhythm tiers**, in chapter 4 next to rhythmic dictation. A
  cadence sets the key; the key signature, meter and first note are given. Tiers: 4–5 quarter notes, mostly steps,
  in major → leaps and minor → quarters, eighths and halves in one bar → two bars with dots. Written with
  StaffEntry's pitched rhythm mode; each wrong pitch or onset is marked. The pitch-only tiers can also be played
  back. *Alt:* two drills (pitch-only in ch. 2–3, with rhythm in ch. 4); rhythm in every tier.
- **Dictation melodies are generated by rules** (mostly steps, leaps filled in, ending on 1̂, or 3̂/5̂ at a half
  cadence), not taken from a tune library. *Alt:* public-domain folk and chorale tunes (real, but a set learners
  would come to recognise); both.

Settled while building it (not asked):
- **The pitch-only tiers use the plain staff answer**, not the rhythm mode: with every note a quarter there's no
  rhythm to write, and typing letters is quicker. The tiers with rhythm use the pitched rhythm mode (a new
  `melody` answer kind).
- **Play mode is offered on every tier**, rhythm tiers included: the notes are checked in order and the rhythm
  isn't, so it is the same task with a longer melody. Any octave counts if the whole melody moves together.
- **Endings:** mostly 1̂, a quarter of the time 3̂ or 5̂ (an open ending, as at a half cadence), always by step.
- **Augmented sixths are named by sound, in a key.** A chord that sounds like an augmented sixth is named one
  whatever its spelling: in A minor F–A–C–D♯ is Ger+6, and so is a written F–A–C–E♭ (as a chord symbol, F7) and
  the same notes played on MIDI. As spelled, F–A–C–E♭ is V7/♭II (the dominant of the Neapolitan, B♭), a numeral
  the app doesn't use; the book reads the lead-sheet A♭7 in C major as Ger+6 (§21.4), and so does the app. The one
  spelling that matters is EnGer+6, which needs ♯2̂ written, and only in major. *Alt:* name a written dominant
  seventh on ♭6̂ as V7/♭II (a new secondary target outside the key, and it would contradict §21.4's lead-sheet
  analysis). (Corrected in the review of M6b: this note first said written F–A–C–E♭ was "V7/♭VII", which the code
  never did.)
- **The Picardy third is read only as the last chord** of a minor-key progression (`picardyReading`); anywhere
  else a major tonic in minor is V/iv.
- **A played diminished seventh is named from its bass** when the spelling is unknown (book fixture 19.6.1.1 keeps
  a separate `playedRoman` for what MIDI can tell).
- **EnGer+6 isn't asked by ear**: it sounds exactly like Ger+6.
- **Progressions voice chromatic chords with their tendency tones** (`voiceAnalysed`): an augmented sixth's ♭6̂
  falls and ♯4̂ rises; N⁶ doubles its bass.
- **Three lesson widgets** as planned (PLAN §8): `MixturePalette`, `NeapolitanExplorer`,
  `AugmentedSixthBuilder`. Their four-part examples, like the lessons', are voiced by the engine and checked by
  `lessonVoiceLeading.test.ts`.
- **The given first note keeps its value** in the rhythm tiers (it has to be written with some value), so the
  first note's length is given too.

Changed after the review of PR #14 (M6b):
- **Every heard chromatic question offers at least two choices.** Dominant-like chords (V, vii°, viiø7 and the
  borrowed ♭VII and vii°7) are all heard between two tonics, I–?–I, and the borrowed-chord drill compares ♭VII and
  vii°7 with V, vii° and viiø7. A question's key is picked only where another choice fits the same progression;
  a test runs every chromatic drill, tier and mode over many seeds.
- **Lesson examples:** V–vi and V–♭VI (19.4) rise in the bass and the leading tone and fall in the other voices,
  doubling the 3rd of the arrival chord; ii°⁶–V⁷ in E♭ (19.3) takes C♭ down to B♭ in the same voice; 21.7 has a
  bass that falls by every half step, A–G♯–G–F♯–F–E (i, V⁶, v⁶, vii°⁶₅/V, Ger⁺⁶, then i⁶₄–V–i). Tests check
  those motions.
- **Melodic dictation:** rhythm tiers obey `length` too (level 3: 4–7 notes, level 4: 5–10); melody rhythms
  never use 16ths, rests or ties, and from level 2 have a dotted note. A repeated 7̂ before 1̂ in minor is raised
  throughout (a repeated note never changes pitch). A melody with the right onsets and pitches but a note
  written shorter (with a rest after it) is right, and the answer says the lengths differ, as rhythmic dictation
  does.
- **The Neapolitan's ♭2̂ doesn't rise to ♮2̂ in an upper voice** (a new `lowered` tendency, for N in every
  position). No voicing did this yet; the tendency keeps it so, and a test checks every key.
- **Augmented sixths are named by sound**: the M6b note above was corrected (see there), and a test pins it.

---

## 2026-12-14 · M6 decisions (harmony, chapters 9 and 16–23)

Asked and decided by the user (§10b):
- **Three parts, one version.** The chapters have 48 book sections between them (practice pages left out), plus
  three tools.
  - M6a: chapter 9 (progression and function), 16 (figured bass) and 17–18 (secondary chords); chromatic
    Roman numerals in the engine; the progression builder.
  - M6b: chapters 19–21 (mixture, the Neapolitan, augmented sixths), and melodic dictation with rhythm (carried
    over from M5).
  - M6c: chapters 22–23 (modulation, enharmonic modulation) and the pivot-chord finder.
  - One version (0.7.0) and one tag, after M6c.
  - *Alt:* two parts (the second about 30 lessons); by layer (all tools first, then all lessons).
- **One lesson per book section**, as for chapters 1–8, with the shortest sections folded into a neighbour:
  about 40 lessons. *Alt:* one per topic (about 20; coarser progress, looser links to the book).
- **The progression builder takes chords three ways:** a palette of the key's chords (diatonic first; secondary,
  borrowed, Neapolitan and augmented sixths as their chapters land), typed Roman numerals (`I vi ii6 V7/V V`),
  and chords played in on the keyboard (MIDI or on-screen, named as in the Live Namer). *Alt:* palette and
  typing only; playing in only.
- **Chromatic chords are labelled as in the book:** V7/V, vii°7/V and viiø7/V for secondary chords; ♭VI, ♭III,
  iv and ♭VII for borrowed chords; N6 for the Neapolitan (also shown as ♭II6); It+6, Fr+6 and Ger+6. Figures stay
  stacked (V⁶₅/V). *Alt:* ♭II⁶ first, and It⁶, Fr⁴₃, Ger⁶₅ (common in other textbooks).

Asked and decided while building M6a (§10b):
- **Placement: one question per harmony lesson, budget 80.** Chapters 1–8 already used 59 of the 60 questions;
  chapters 9 and 16–18 get one question each (read where a drill reads, otherwise hear): 59 → 79, about 13
  minutes for someone who knows everything. *Alt:* two per lesson with the budget at 95; harmony left out of the
  placement test.

Settled while building (M6a, not user-facing choices):
- **The progression builder's text is its one source of truth.** Palette buttons and played chords add numerals
  to it, removing a chord rewrites it; so a progression keeps its numerals when the key changes. It's a fourth
  Sandbox tab, not a page of its own.
- **Minor's subtonic VII leads to III in the flowchart** (book §9.4.1), not home like vii°; a borrowed ♭VII in
  major isn't held to that (§9.6: it stands for any function but tonic).
- **The palette doesn't mark the usual next chords after I** (I goes anywhere, so every button would be marked).
- **Lesson grouping:** 20 lessons for 23 sections: 9.1 with 9.2 (harmonic rhythm), 16.1 with 16.2, 17.1 with
  17.2. Lessons for 9.3 and 9.6–9.8 have hear-only try-its: their progressions have no read drill.
- **Borrowed chords in major are named from M6a**, not M6b: chapter 9.6 (the subtonic ♭VII in popular music)
  needs ♭VII, and the progression builder should accept it. A major key's chord made of the parallel natural
  minor's notes is named as in minor, with ♭ on lowered roots (♭III, iv, ♭VI, ♭VII, ii°). The order is diatonic,
  then secondary, then borrowed, so E major in C is V/vi. The mixture lessons and drills stay in M6b, with the
  Picardy third.
- **A chord that's diatonic and secondary at once is named diatonically** (F7 in C minor is IV7, using the raised
  6̂ the engine counts as diatonic; `secondaryReadings` also gives V7/VII), since book §17.3 says only where it
  goes decides.

Changed after the review of PR #13 (M6a):
- **Tendency tones are an option of `voiceProgression`**, used for secondary chords (drill and visualizer): no
  doubled leading tone or 7th, the leading tone rises by step in an outer voice, the 7th falls by step. With it,
  voicings may be open, double any tone and leave out a root-position 5th. *Alt:* always on (it would change every
  cadence drill and widget voicing; the M7 checker is the place to extend it, PLAN §9 M7).
- **Where a secondary chord resolves:** V⁴₂/x → x⁶ (as the review asked). vii°⁴₂/x → x⁶₄ instead of x⁶: its 7th is
  in the bass and falls to the target's 5th, while x⁶ would make it leap. viiø⁶₅/x → x⁶: its bass and 7th are a
  perfect 5th apart and both fall by step into x, which is parallel 5ths. vii°⁶₅/x → x⁶ too (second review): there
  the bass and 7th are a diminished 5th apart, and falling into x turns it into a perfect 5th (A2–E♭4 → G2–D4 for
  vii°⁶₅/V in C). In x⁶ the 3rd of a major or minor triad isn't doubled (tendency voicings make that cost more).
- **With the leading tone in the bass, the voice a diminished 5th above it falls by step** (third review): in
  root-position vii°/x that's the triad's 5th (the target's 4̂), which had always risen, turning the d5 with the
  bass into a P5 (F minor vii°/V: B2 F3 F4 D5 → C3 G3 E4 C5). A rule in the tendency voicing, so it covers vii°7
  and viiø7 in root position too; a doubled 3rd in the target is allowed where it follows.
- **Secondary questions cache their slow parts** (second review; the drill test had timed out in CI): the
  numeral of each choice, by key, type, target and inversion, and the voiced resolution, by key, target and chord.
  The drill test runs one test per drill, so each has its own time budget and a failure names the drill. *Alt:*
  a longer timeout (hides the cost from the app too).
- **Flowchart:** a secondary chord of V may go to the cadential I⁶₄; a secondary dominant may go to a secondary
  chord whose target is a 5th below its own (a chain, V7/vi → V7/ii → V7/V → V). Leading-tone chords don't chain.
- **The six-four drill's second pedal pattern is I – IV⁶₄ – I again, with the 3rd on top at the end** (in place of
  V – I⁶₄ – V, which also fits the cadential definition).
- **Lesson examples are checked:** every four-part `<Example>` in chapters 9 and 16–18 is tested for parallels and
  augmented 2nds, except the two pop lessons whose chords plane on purpose (subtonic-in-pop, i-vii-vi-vii).
- **Book fixture for chapter 17** (`tests/fixtures/book/ch17.json`): 17.7.2 and 17.7.4, read from the answer images
  (the page has no text for them); 17.7.1, 17.7.3 and 17.7.5 are part writing with many answers. The 17.3 cases
  moved there from ch18.json.

---

## 2026-12-14 · M5b decisions (tapping, writing rhythms, chapter 4 placement)

Asked and decided by the user (§10b):
- **Placement: chapter 4 gets one question per lesson** (read; hear for 4.2, which has no read drill): 53 → 59
  questions, under the 60-question budget. Tapping and writing questions stay out of the placement test: it checks
  knowledge, and runs before tap timing is calibrated. *Alt:* two per lesson with the budget raised to 65; one tap
  question for the chapter.
- **Write drills: "Finish the bar" and "Rewrite it clearly"**, as in the book's §4.6 exercises. Finishing accepts
  any well-written ending; rewriting needs the same sound (starts and lengths) written clearly. *Alt:* write from a
  description ("dotted quarter, eighth, half"); all three kinds.
- **Dictation is graded on onsets**, plus correct notation. A note written shorter with a rest after it is mentioned
  in the feedback but not wrong, since piano notes fade (the same rule as tapping). *Alt:* onsets and lengths.
- **Melodic dictation with rhythm (PLAN §7.6) is deferred to a later milestone** (listed under M6 in PLAN §9).
  M5b's dictation is rhythm-only; StaffEntry's pitched rhythm mode is ready for it. *Alt:* build it in M5b.
- **Tap grading matches in order** (PR review): a note's window can overlap its neighbour's (compound-meter
  sixteenths are a sixth of a beat apart, under two windows), and closest-pair matching then gave a steady tapper
  most of a window late the next note's tap: 147 of 300 "Compound meters" questions in Tap it back marked wrong,
  with feedback like "Beat 1: 427 ms late" beside a 52 ms average. `gradeTaps` now takes the order-preserving
  matching with the most hits, then the least total error (dynamic programming, like an edit distance). *Alt:*
  cap each window at half the gap to its neighbours (simpler, but it narrows the window exactly where notes are
  fast).
- **Rests must not hide beats** (PR review; the "Writing rhythms clearly" lesson says so). `notationIssues` flags
  a rest across a beat (`restHidesBeat`), except the standard cases: a half rest on beat 1 or 3 of 4/4 (never across
  the middle), a dotted rest that fills one compound beat, and a whole rest for a whole bar. **A whole rest at the
  start of a bar fills the bar in any meter** (a bar rest), so `rw` is a full bar of 3/4 or 6/8, in checks, beat
  counts, playback and taps; the tick functions take the time signature for this. A half rest filling 2/4 or 3/4 is
  flagged (write a whole rest). *Alt:* only check rests in the write drills.

Settled while building (not user-facing choices):
- **Latency calibration isn't in MidiService** (PLAN §5 lists it there). A tap's time only means something against
  the rhythm's start on the audio clock, which AudioService knows: `playTimed`'s `onStart` gives it on the
  `performance.now()` clock (via `AudioContext.getOutputTimestamp`), the same clock as key and MIDI timestamps. The
  UI (`Tap/useTapRun`) does the timing, the engine (`estimateLatency`) the maths, and the result is a setting
  (`tapLatencyMs`). MidiService stays free of audio. *Alt:* a MidiService method that's handed the click times.
- **One latency for every input.** The output side (speakers, Bluetooth headphones) is usually most of it and is the
  same whatever you tap on. *Alt:* one per input source (more calibration for little gain).
- **Taps: Space or any piano key** (MIDI, on-screen, computer keys), all as `noteOn`. The first Space or key starts
  the count-in. Taps more than half a beat before the rhythm are dropped (tapping along to the count-in). Extra
  taps make the answer wrong, as decided in "M5 decisions".
- **Clicks keep going while you tap**, except in the hardest tier of each tapping drill (count-in only).
- **Rhythm entry keys follow MuseScore:** 3 16th, 4 eighth, 5 quarter, 6 half, 7 whole, `.` dot, `0` rest. `T` ties
  and `U` turns triplets (duplets in compound meters) on and off, since MuseScore's Ctrl+3 is a browser shortcut.
  On a rhythm-only staff a number key adds a note (typing "5 5 4 4" writes q q 8 8); a note is changed by
  deleting it and typing the new value.
- **The reducer keeps rhythm beside the pitches** (a `rhythm` array with the same index as `columns`), so pitch
  editing and its tests didn't change. Pitched entry with rhythm works but no drill uses it yet.
- **The beat count under the staff says only how full the bars are**, not whether the rhythm is written clearly:
  that's what the drills check.
- **The engine's notation check also flags unfinished tuplets** (`incompleteTuplet`), which written rhythms can have.
- **Weak spots:** tapping logs `tapping: in time → late | early | missed | extra`, dictation the first beat heard
  wrong as rhythm text (`8. 16 → 8 16 16`), writing the notation problem. None of the three has `focus`: their
  targeted drill is the same drill and tier.
- **Where the drills sit:** Finish the bar in 4.1 (filling the bar), Tap what you see and dictation in 4.2, Tap it
  back in 4.4, Rewrite it clearly in 4.6.

## 2026-12-14 · Static hosting on Vercel
Asked and decided by the user (§10b): host the app now, pulled forward from the roadmap (PLAN §1 non-goals, §11).
- **Vercel**, through its GitHub integration: production from `main`, a preview URL per PR. `vercel.json` sets
  the build and an SPA rewrite to `index.html`. No accounts or server: progress stays in the browser.
  - *Alt:* GitHub Pages (PLAN's earlier plan). Needs a `/undertone/` base path and a 404.html workaround for
    browser routing, and has no per-PR previews.
  - *Alt:* Cloudflare Pages or Netlify: about the same as Vercel.
  - Vercel's free Hobby plan is for non-commercial use, which fits.
- **Address: `*.vercel.app` for now**; a custom domain (a subdomain of the user's domain) can be added later.
  Progress is stored per origin, so a change of address means one backup and restore (noted in Settings and the
  CI/CD guide). *Update 2026-12-14:* the user added `undertone.ethas.net`, now the address the docs link.
- **Production deploys from `main`**, not from tags: `main` is protected by required CI checks, and the tag-based
  GitHub Release zip stays as is. *Alt:* deploy production only on `v*` tags (slower to see merged work).
- **Credits in the app:** Settings → About and credits (MIT code, CC BY-SA lessons, CC BY 3.0 piano samples), since
  a public site distributes the samples and lesson text.

## 2026-12-14 · Beam errors only where every convention agrees (M5a review)
The notation-error drill planted beam errors by joining two neighbouring beat groups. Over half of those were
standard engraving: four eighths in 2/4, half-bar beaming in 4/4 (beats 1–2 or 3–4), 4+2 in 3/4. The lesson itself
says engravers write these, so the drill was marking accepted notation wrong (found by the user in review).
- **The engine's checker (`notationIssues`) accepts** a beam that stays inside one beat, or that runs from a beat
  to a later beat in the same bar without crossing the middle of a quadruple bar (`isAcceptedBeamGroup`).
- **The drill plants only groupings no convention accepts:** across the middle of 4/4, a compound beat beamed in
  twos, a simple meter beamed in threes, or any group that doesn't start and end on a beat. A test checks that
  no planted beam is an accepted grouping.
- Auto-beaming (`beamGroups`) still beams by the beat, as the book does.
- *Alt:* keep the book's strict rule in the checker and only change what the drill plants. Rejected: the
  checker will also grade written rhythms in M5b, and it shouldn't reject a half-bar beam there either.
- *Alt:* accept fewer conventions (whole bars of 3/4 or 6/8 are less common). Kept them accepted: the drill
  should only call something wrong when it's wrong for every reader.
- Also: the drill now keeps its chosen outcome for 20 build attempts, so outcomes that fail to build more
  often (beam errors in sparse bars) aren't under-represented.

## 2026-12-14 · Chapter 4 lessons and rhythm drills (M5a)
Sources read for each section: the book (4.1–4.6), Open Music Theory 1.08–1.11, Schmidt-Jones ch. 2, Mount
1.01–1.04, MT21c (links only). All lesson text is original; nothing is adapted closely enough to need a footnote.
- **Counting syllables: Open Music Theory's system** ("1 + 2 +", "1 e + a", compound and triplets "1 la li",
  duplets "1 +"). The book has no counting system. Lessons mention "1 and a 2 and a" (Schmidt-Jones) and Takadimi.
- **3/8 is simple triple** (book §4.7.2), with a note that it is often felt in one at fast tempos (Schmidt-Jones).
- **Beam by the beat** (book §4.6). Lessons note that many engravers beam four eighths per half bar of 4/4;
  drills treat any beam across a beat as an error. *(Superseded above: drills only flag beams no convention uses.)*
- **Hidden beats:** a note starting off the beat may cross a weak beat (the book's accepted "8 q 8"), but not
  the middle of a quadruple bar or any compound beat (OMT, MT21c). Lessons note that lead sheets often skip the
  tie across beat 3.
- **Rhythm drill design.** Bars are built from one-beat cells and kept only if the engine says they're well
  written; the notation-error drill asks the engine what's wrong with the bar it made, so answers and checker
  agree. Meter by ear plays a low note on each downbeat and no clicks (clicks would give the meter away).
  "Which time signature?" leaves out choices the bars would look identical in (2/2 vs 4/4 without eighths).
- **Chapter 4 stays out of the placement test until M5b** (as planned): with it, the test would pass its
  60-question budget, and the 4.2 lesson's try-it is hear-only.

## 2026-12-14 · M5 decisions (rhythm, chapter 4)

Asked and decided by the user (§10b):
- **Two parts, one version.**
  - M5a: the rhythm engine; rhythms on the staff (durations, dots, ties, rests, tuplets, beaming); playback on
    the audio clock; a metronome; read and hear drills (time signatures, note values, meter by sight and ear,
    notation errors); and the chapter 4 lessons.
  - M5b: tapping (latency calibration, tap-back, tap what you see), writing rhythms on the staff, rhythmic
    dictation, and chapter 4 in the placement test.
  - One version (0.6.0) and one tag, after M5b.
  - *Alt:* one PR (a long wait and a very large review).
- **Rhythm entry extends StaffEntry** (as PLAN M1/M5 say).
  - Every column gets a duration (default quarter), plus rests, dots and ties.
  - Durations are chosen from a palette, or with number keys as in notation programs.
  - Pitch drills ignore durations. A rhythm-only setting draws on a one-line percussion staff.
  - *Alt:* a separate rhythm-only `RhythmEntry` (simpler, but pitch-plus-rhythm dictation would need the
    extension later anyway).
- **Tap grading: tempo-relative.**
  - Taps are matched to the expected onsets in order, after latency correction.
  - A tap counts within ⅛ of a beat (at least 35 ms). Missing or extra taps are wrong, and a question is right
    only if every onset is hit.
  - Feedback shows the taps against the rhythm on a timeline.
  - *Alt:* lenient with partial credit (sloppy timing passes); a fixed 50 ms window (too hard when fast, too
    loose when slow).
- **Tuplets: triplets and duplets.** Eighth and quarter triplets in simple meters, and duplets in compound
  meters, as the book drills them. Other tuplets appear in the lesson only.
  - *Alt:* triplets only; general n:m tuplets (beyond chapter 4).

---

## 2026-12-14 · M4b decisions (placement test, custom sets, chapter 6–8 lessons)

Asked and decided by the user (§10b):
- **One PR** for the rest of M4: lessons for chapters 6–8, the placement test, custom sets and Clear progress.
  v0.5.0 is tagged after it merges. The M4a PR bumped the version and added the 0.5.0 changelog section too
  early. The M4b PR renames that section to cover all of M4. From now on, a milestone split into parts gets one
  version and one tag, after its last part. *Alt:* a third PR (M4c) for placement and custom sets.
- **Chapter 6–8 lessons:** one per book section, as in M4a. That makes 12: 6.1–6.5, 7.1–7.4 and 8.1–8.3. The
  "Summary" and "Practice Exercises" pages aren't lessons.
- **Placed out = marked and seeded.** A lesson passed in the placement test shows "Placed out", which counts as
  done on the course map. Each read or hear drill tier it tested gets an SRS item, reviewed as if known well, with
  the next review about three weeks away: light review (PLAN §6). Results are kept in a `placement` row of the
  `settings` table: no schema change, and backups already carry it. *Alt:* mark only (placed-out drills would
  come back as new material); seed only (lessons would look not started).
- **Placement test shape: per lesson, adaptive.** Chapters go in course order: 1–3, then 5–8 (chapter 4 waits
  for M5). Each lesson gets two questions from its drills, in read and hear modes. Both right passes the lesson.
  The test stops after the first chapter where fewer than half the lessons pass. *Alt:* per chapter, 80% to pass
  (coarser); all four modes (about 15 minutes).
  Details settled while building it (not user-facing choices):
  - The lesson's try-it drill and level come first. A lesson with no hear drill gets a second read question. The
    major scale lesson, whose drills only write and play, gets one write question.
  - "I don't know this" counts as wrong. Guessing isn't encouraged: a wrong guess only costs that lesson.
  - Answers aren't saved as sessions or mistakes: one question is too little to grade a drill or mark a weak spot.
  - Seeding skips drill tiers that already have an item, so a placement never overwrites real practice. A retake
    only adds placed lessons.
- **Custom sets: a new table, graded.** Dexie schema v3 adds `customSets`, one row per set: a name and a list
  of drill tier and mode entries. A set runs like Practice today, one block per entry, and each block grades
  its own SRS item. Sets import and export as JSON. Backup merge adds sets by id. *Alt:* a `settings` row (no
  migration, but merging needs its own code); practice-only sets (wouldn't count toward mastery).
  Details settled while building it:
  - Ids are UUIDs and are kept in exported files, so importing a set again updates it instead of adding a copy.
  - An imported entry this version doesn't have (an unknown drill, level or mode) is left out, and the import
    says how many were. A set left with no entries is skipped. This lets a file from a newer app mostly work.
  - Each set has one block length for all its blocks: 5, 8 (the Practice today length, the default), 10 or 15
    questions. A set has at most 40 blocks.
  - Practice today's block runner moved into a shared `BlockSession` component, so sets run exactly like it.
  - Clear progress keeps custom sets: they're the user's content, not progress.

---

## 2026-12-13 · Staffs wait for the music font (M4a review)

- **Bug:** on a cold first load, staffs could be drawn before VexFlow's Bravura font had loaded. Glyphs were then
  measured with fallback widths: the first key-signature accidental overlapped the clef and the rest were unevenly
  spaced (A major and A♭ major in "Major key signatures"). A reload was fine, because the font was cached.
- **Fix:** `loadStaffRenderer` resolves only after `document.fonts.load` of Bravura and Academico. Every staff
  (Staff, StaffEntry, KeySignatureEntry) draws through it, so none draws early. It waits at most 3 s, and it
  continues if a font fails, so a staff is never blank. *Alt:* redraw when the font arrives. Rejected: the staff
  would visibly jump, and every component would need to listen for it.
- **Tests:** unit tests check that the loader doesn't resolve before the fonts, imports and waits only once,
  survives a failed or never-loading font, and works without the font API (jsdom). I couldn't reproduce the race
  locally, even with the CPU slowed 20×: the font is embedded in the JS chunk, so it decodes almost at once on a
  fast machine. So there is no e2e for it.
- **Lesson fix:** the two signature examples in "Major key signatures" show each key's tonic. They had used E4 as
  a placeholder, which A♭ major has to mark with a ♮.

---

## 2026-12-13 · Lesson sources and terminology (PLAN §8)

How lessons are written: for each chapter, read the Puget Sound section, then what OMT, Mount, Schmidt-Jones and
Hutchinson cover on the same topic (LibreTexts copies where the original sites refuse automated fetches). Lessons
are original text; ideas the book lacks (tetrachord method, white-key interval shortcuts, the "last flat is 4̂"
rule, closely related keys…) come from the comparison. No text is adapted, so no footnotes are needed yet.

Where the sources disagree, the lessons follow the book and name the alternative:
- **Half step** = any two keyboard-adjacent notes, diatonic (E–F) or chromatic (C–C♯). *Alt:* Mount keeps "half
  step" for the diatonic kind only. Semitone and whole tone given as synonyms.
- **Accidental** = the sign (♯ ♭ ♮), not the note. *Alt:* Schmidt-Jones also uses it for an altered note.
- **Middle C = C4** (scientific pitch notation). Other octave-numbering systems mentioned, not used.
- **Augmented and diminished written + and °** (as the book and `formatInterval`). *Alt:* A and d (OMT, Mount),
  aug and dim; named in lesson 5.5.
- **8̂ vs 1̂**: the top note of a scale is the tonic again; the lessons write 1̂ and note that some books write 8̂.
- **Leading tone** (half step below the tonic) vs **subtonic** (whole step below, natural minor).
- **Natural minor**, also given as pure, diatonic or Aeolian minor.
- **Finding interval quality**: the major-scale method first; counting half steps only as a check (the book's
  table), since OMT warns that counting alone can't give the size. White-key exceptions as a shortcut.

Added for chapters 6–8 (M4b):
- **Chord symbols** as in the book: D, Dm, D°, D+; Cmaj7, C7, Cm7, Cø7, C°7. *Alt:* mi/min/− for minor (OMT
  uses "mi"), o/dim, aug, M7/Δ7, m7♭5 and dim7. All of these are named in the lessons.
- **Inversions**: slash chords first (the book's way in ch. 6), with figured bass (6, 6/4; 7, 6/5, 4/3, 4/2)
  introduced alongside. The drills and Roman numerals already use figures, and OMT and Mount teach them here.
  The book's "I/3rd" is mentioned.
- **Roman numerals for sevenths** as in the book (8.3): a plain 7 is a minor 7th, M7 a major 7th, plus ø7 and °7.
- **Minor-key chords**: natural minor, with the raised 7̂ in V and vii° (and V7, vii°7). VII and the other forms
  are explained. This is what the drills and the chord ladder already use.
- **Cadences**: the book's four (authentic, half, plagal, deceptive), plus PAC and IAC now, since the cadence
  drill uses them (the book adds them in 13.1). The British names (perfect, imperfect, interrupted) are named as
  alternatives, and the Phrygian half cadence is mentioned.
- **Sus chords** (6.5): sus4 = root, P4, P5, and plain "sus" also means sus4; sus2 = root, M2, P5 (also
  written "sus9"). Always in root position, as in the book, so the chord drill's new `sus2` and `sus4`
  qualities never invert. The `triads.sus` drill covers read, write and play. It has no hear mode, because
  Csus2 and Gsus4 share their notes. (It got
  one later: see "A fuller chapter 6".)
- **IV/5̂** (8.2) is explained by its contents over the bass (the 7th, 9th and sus4 of V). G9sus4 and G11 are
  named as jazz spellings.

---

## 2026-12-13 · M4 decisions (lessons layer and course map)

Asked and decided by the user (§10b):
- **M4 ships as two PRs.** M4a: MDX lesson pipeline, lesson page, course map, backup and restore, and lessons
  for chapters 1, 2, 3 and 5. M4b: lessons for chapters 6, 7 and 8, the placement test, custom practice sets,
  and clearing progress (added to the plan by the user). *Alt:* all lessons first (backup later); one PR.
  *Why:* backup protects progress before more of it builds up; the placement test needs every ch. 1–8 lesson.
- **One lesson per book section** (practice-exercise sections excepted; a very short section such as 6.6 Summary
  can fold into a neighbour): about 29 lessons for ch. 1–3 and 5–8, each 5–10 minutes. *Alt:* one per chapter
  (long pages, coarse progress); grouped by topic (no 1:1 link to the book).
- **Custom practice sets are playlists of existing drills** (each with a mode and level), run as one mixed
  session, imported/exported as JSON. *Alt:* also override a drill's parameters (per-generator forms); a raw
  JSON drill editor.
- **MDX with `remark-gfm`** (plus `@types/mdx`) on top of the planned `@mdx-js/rollup`: standard Markdown
  footnotes (for attribution, PLAN §8) and tables. *Alt:* our own `<Footnote>`/`<Table>` components.
- **Mastery comes from memory strength (FSRS)**, per drill: *new* (never done), *learning*, *familiar* (next
  review at least 7 days away), *mastered* (stability at least 21 days). A chapter shows the share of its drills
  mastered. *Alt:* recent accuracy (one good session = mastered, ignores forgetting); highest tier passed.
- **A lesson is done once its try-it drill is finished** (any score). The try-it session is saved like a targeted
  weak-spot session: item id `lesson:<id>`, no SRS grade, so no schema change and backups include it. A lesson
  that was opened but not tried shows as *started*. *Alt:* done when opened; a "Mark as done" button.
- **Chapter 4 (rhythm) and chapters 9–35 get lessons in the milestones that build their drills** (M5–M9), as
  the plan has it; the course map lists every chapter and says which milestone brings it.

## 2026-12-13 · MIDI loopback: don't hear our own output (M3b review)

With a loopback output like the macOS IAC Driver, the app heard its own MIDI playback as input: play-mode drills
could take the question's notes as the answer, and the built-in piano sounded them anyway.
- **Listening to all inputs skips the input that is the chosen output's port**, matched by name and manufacturer
  ("IAC Driver Bus 1" / "Apple Inc."). Settings names the input it leaves out. *Alt:* match by id (ids for the
  two directions differ, so it can't work); always skip it, even when chosen (but a keyboard with its own sound is
  also one port both ways, and someone may want to play it while it plays the app's sounds).
- **Chosen on purpose, it's used, with a warning in Settings** ("This input is also your MIDI output…").
- **Exact echoes are dropped:** an incoming note-on, note-off or pedal message matching one we sent within
  50 ms (same channel and note) is ignored, and each sent message cancels one echo. This covers the chosen-on-
  purpose case and hardware MIDI-thru loops. *Alt:* a few ms, as suggested (but browser timer and event-loop delays
  can exceed that, and pressing the same key within 50 ms of the app playing it is very unlikely).

## 2026-12-13 · M3b decisions (Weak Spots, targeted drills, MIDI export and output)

Asked and decided by the user (§10b):
- **Our own MIDI file writer instead of `@tonejs/midi`** (a departure from PLAN §2). *Alt:* `@tonejs/midi` as
  planned: well known and can also read files, but last published in April 2022, with two dependencies and about
  290 KB unpacked for features we don't use. *Why:* the app only writes simple files (one track, a tempo, notes),
  which is about 100 lines (`io/midi/midiFile.ts`); tests parse the bytes back with a small reader.
- **MIDI export in four places:** drill prompts and answers (with the key-setting cadence), the Live Namer's held
  chord, a Sandbox recorder (what you play, with its timing), and the chord ladder and circle of fifths. One
  `MidiExport` button everywhere: click to save a .mid, or drag it into a DAW.
- **MIDI output sends the app's playback; echoing your own keyboard is a separate setting, off by default.**
  Settings: output device, channel, and sound = built-in, MIDI out or both. *Alt:* send everything whenever an
  output is chosen (simpler, but a keyboard that is both input and output could feed back into itself).
- **Weak spots narrow and heal.** Each generator can narrow its drill to the confused pair (m6 vs M6, PAC vs
  IAC); if it can't, the targeted drill is the same drill, tier and mode. A confusion's weight halves every two
  weeks, and a targeted session at 90% or better clears it. Weak Spots shows the top confusions per topic with a
  six-week trend. *Alt:* narrow but only decay with time; replay the drills where mistakes happened (simpler, less
  focused).

Agent decisions (flagged in the PR):
- **Narrowing reads the logged labels** (`Generator.focus(params, confusion)`), so mistakes saved before M3b work
  too and the `mistakes` rows keep their shape. *Alt:* store machine-readable ids with each mistake (a row-shape
  change, and old rows couldn't be targeted). Cost: a generator's confusion labels are now part of its contract
  (`focus.test.ts` answers every built-in drill wrongly and checks the narrowing).
- **A weak spot is a pair, both ways round** (m6 → M6 and M6 → m6 together), keyed by topic and the sorted pair,
  and its targeted drill uses the drill, tier and mode of the latest mistake. The right chord in the wrong
  inversion narrows to that one chord; key signatures, note names and played notes don't narrow (same tier).
- **Targeted sessions are saved as sessions with item id `weak:<key>`** and no SRS item, so clearing a weak spot
  needs no new table. Their mistakes count like any others.
- **The practice mix rounds to blocks** (15 minutes ≈ 11 blocks: 6 reviews, 3 weak spots, 2 new); a share without
  enough blocks passes them to reviews, then weak spots, then new material. Blocks are spread evenly.
- **MIDI out without a connected output falls back to the built-in piano**, so drills don't go silent when a
  device is unplugged; with MIDI out, questions autoplay before the first click (MIDI needs no audio unlock).
- **Drag-out uses Chrome's `DownloadURL`** with a data: URL. Dropping on the desktop or a folder works in Chrome
  and Edge; DAWs that accept dropped files take it on Windows, and on macOS it depends on the DAW. Clicking always
  downloads. *Alt:* the File System Access API (more code, a save dialog every time).
- **The Sandbox recorder keeps played timing** (no quantising) at 120 bpm in the file, starting at the first note.
- **Persistent storage is requested after the first saved session**, once per app start, not at first launch:
  Firefox shows a prompt, which makes more sense once there's progress to keep. Settings shows the result and can
  ask again.

## 2026-12-13 · Deny fsevents' install script (`allowScripts`)

npm 11.21 warns about every dependency whose install scripts aren't listed in package.json's new `allowScripts`
field, and the npm docs say a later release will block unlisted scripts. The only one here is fsevents (macOS-only,
optional, pulled in by Vite). Its lockfile entry says `hasInstallScript`, but the installed package has no install
script and ships a prebuilt binary, so `"fsevents": false` (`npm deny-scripts fsevents`) loses nothing. *Alt:*
`npm approve-scripts fsevents`, which pins the approval to 2.3.3 and warns again on every fsevents bump. *Why:* a
name-only deny covers every version, so a future fsevents can't start running code at install time unnoticed.

## 2026-12-13 · M3 decisions (M3a: chords, Roman numerals, cadences, functional ear training)

Asked and decided by the user (§10b):
- **M3 ships as two PRs.** M3a: triad and seventh-chord drills, Roman numerals, cadences, scale degrees and
  functional ear training, the circle of fifths and chord ladder. M3b: Weak Spots and targeted drills, the
  plan's 50/30/20 Practice mix, MIDI export and output, persistent storage. v0.4.0 is tagged after M3b.
- **Functional ear training: a cadence (I–IV–V–I) before every question, in a new key each time.** *Alt:* once per
  session in a fixed key (faster, but invites answering from absolute pitch memory); per tier. *Why:* the skill is
  hearing what a note or chord does in a key. "Without the cadence" replays just the question.
- **Weak-spot drills are practice-only** (M3b): built on the fly from recent mistakes, no SRS items of their own and
  no schema change. *Alt:* an SRS item per confusion.
- **Widgets live in Sandbox tabs** (Live Namer, Circle of fifths, Chord ladder) until lessons embed them in M4.
  *Alt:* a separate Tools page; only next to drills.
- **Backup and restore of progress** added to the plan (M4), with persistent storage requested in M3b.

Agent decisions (flagged in the PR):
- **`diatonicChord` in the engine:** in minor, chords on 5̂ and 7̂ use the raised leading tone (V, V7, vii°, vii°7)
  and the rest natural minor (i, ii°, III, iv, VI), as the book does. III+ and the other melodic-minor chords wait for
  M6's mixture.
- **Four-voice voicing for heard and shown progressions** (`engine/voicing.ts`): bass in E2–G3, three upper
  voices in close position, the last chord's top note fixed when the cadence type needs it (PAC: the tonic).
- **No parallel 5ths or octaves in voiced progressions** (from review, before merging M3a): the first version chose
  each chord's upper voices greedily, so in 262 of 400 generated cadences the upper voices moved in parallel with the
  bass (mostly IV→V, ii⁶→V, vi→V), and the key-setting I–IV–V–I had them too. Now every chord has candidate
  voicings (bass octave × top note × octave) and a shortest-path (Viterbi) search picks the cheapest sequence: 1000
  per parallel or contrary perfect 5th or octave between any two voices, plus small costs for upper-voice movement,
  leaps beyond a major 3rd and all voices moving with the bass, and a small bonus for soprano–bass contrary motion.
  So IV→V comes out the textbook way (upper voices down, bass up). Tests check every key and cadence pattern, 2000
  generated cadence questions across types, keys and modes, and every key's I–IV–V–I. *Alt:* fixed textbook
  voicings per progression (no variety, every key hand-checked); the full voice-leading checker (M7, too early).
  `parallelPerfects` is exported for the M7 checker to build on.
- **No augmented 2nds in a voice** (from review, before merging M3a): in minor, 6̂ moving to the raised 7̂ (F→G♯ in
  a minor, on iv→V, VI→V or ii°⁶→V) made a melodic augmented 2nd in 366 of 2,000 generated cadence phrases. The
  voicing search now penalises it like a parallel (`augmentedSeconds`, from spelled pitches: one letter, three half
  steps, so F→A♭ doesn't count), and 6̂ goes down to 5̂ instead (F→E, with the raised 7̂ reached from above). The
  same tests now assert none. *Alt:* use melodic minor's raised 6̂ (F♯) before V (changes the chords the drills ask
  about).
- **Prompts can carry a `context`** (the key-setting cadence), and `playSteps` takes a length per step: cadence
  chords 0.75 s, a 0.5 s rest, then the question at its own pace. Feedback can carry it too, so "Hear the answer"
  replays it in the key.
- **Chord answers:** written chords are checked for spelling ("G♭ sounds right, but this chord spells it F♯"), then
  wrong/missing notes, then the bass (inversion); played chords by sound and bass only. Doubling and octave don't
  matter. Roman numeral read mode offers six numerals: the same chord's other inversions, then chords a 3rd away
  (they share two notes), then the rest. By ear only the function is asked (root position, no figures).
- **Cadences:** a short phrase `I – (IV or ii⁶) – V – I` and variants; IAC is either V–I with the 3rd or 5th on top,
  or V⁶–I. Labels in the key's case (V–i, VI in minor).
- **Scale degrees:** read mode in minor shows 7̂ raised (leading tone) or not (subtonic); by ear and in play mode
  the cadence's raised 7̂ is used. Play mode accepts any octave (the skill is finding the degree).
- **Circle of fifths:** HTML buttons on a circle (keyboard and screen readers for free) rather than SVG shapes; the
  three two-name keys pick the spelling with fewer accidentals (B, D♭; F♯ for the 6-accidental tie).
- **Chord ladder** marks tonic, predominant (ii, IV) and dominant (V, vii°) by colour *and* text; iii and vi are left
  unmarked until chapter 9.
- **Answer buttons size to their labels** and wrap (flex), since cadence names are long.
- **Bug fix found on the way:** StaffEntry reported changes from a passive effect, so Enter pressed right after the
  last key could check the previous answer. Changes are now reported in a layout effect and the Check button reads
  them from a ref (`tests/e2e/chords.spec.ts` fails without this).
- **Spelling a near-miss played note:** a natural next to an expected note first (F next to E), then the same letter
  with one accidental (G♭ next to G, not F♯), then any neighbouring letter.

## 2026-12-13 · M2b decisions (fundamentals: notes, key signatures, scales, sight-reading)

Asked and decided by the user (§10b):
- **Timed note naming: speed affects the grade.** Each tier of a timed drill has a target time (`targetMs` in
  the drill JSON). A right answer slower than the target still shows as correct but counts half towards the SRS
  grade, and the summary shows the typical time against the target. No countdown. *Alt:* show the time only;
  a countdown that marks slow answers wrong. *Why:* reading fluency is the goal of the timed drills, without the
  stress of a clock on screen.
- **Writing key signatures: place accidentals on the staff** (new `KeySignatureEntry`). Checked for type, count,
  order (F C G D A E B / B E A D G C F) and each accidental's line or space, with an explanation of the first
  problem. *Alt:* pick the accidentals from a list; only multiple choice.
- **Two-step spelling in StaffEntry:** with a note selected, a row of its spellings (G♯ | A♭) appears under the
  staff; R and the accidental keys still work. *Alt:* a separate input used only by some drills.

Agent decisions (flagged in the PR):
- **Targets:** 4 s for a new clef, 2.5 s for the faster tier, 3–5 s with ledger lines or C clefs. Half credit for
  slow answers (not zero), so slowness lowers the grade without hiding that the reading was right.
- **Letter keys answer note names.** Choice options can carry a `key`; ChoiceAnswer listens in the capture phase
  and stops the event, so the computer-keyboard piano doesn't also play. Number keys still work.
- **Key signature typing:** letters place an accidental of the current type at its standard place for the clef
  (positions from the same tables VexFlow uses, `engine/notation.ts keySignatureLayout`). `#` and `-` switch
  type; `b` means "flats" only as the first key of an empty signature in sharp mode, otherwise it's the letter
  B (so `# f c g d a e b` ends with B♯, and `b b e` gives B♭ E♭). Clicks can place an accidental anywhere, so
  wrong lines or spaces are possible and get their own feedback. The glyphs are an SVG overlay over an empty
  VexFlow staff.
- **Playing a sequence (`steps` answers):** with one note per step every key press is a step (legato playing
  works); with chords, each captured chord is a step (chord-capture setting; latch Submit). Scales are played
  this way, one octave up.
- **Sight-reading tiers:** single notes → three-note steps → 4–5 notes with leaps → melodies in keys up to three
  sharps or flats → triads. Pitch only; rhythm waits for M5. Notes are diatonic to the key shown.
- **Key signature read mode** offers six keys: the answer and its nearest neighbours by signature.
- **New material in Practice today comes from a two-chapter window:** the earliest chapter with anything new and
  the next. Without it, the read → hear → write → play rotation pulled chapter 3 "hear minor scales" into a first
  session because chapters 1–2 have no ear drills.
- **One-note-per-column entry (melodies, scales):** each typed letter is the next note while there's room,
  instead of replacing the note just typed (or the given tonic).
- **Spelling buttons** leave out double sharps and flats unless the note already is one (R still reaches them).
- **Low and high notes in play mode** (from review): bass, alto and tenor clef questions often need notes below C3,
  under the KeyStep's default range and where the on-screen piano opens. Questions keep their real register
  (reading bass clef means playing there; the exact octave is part of what's checked). Instead: a play question
  scrolls the on-screen piano to the whole octaves (C to C) around its notes (`inputStore.pianoFocus`, not the
  exact notes, which would give the answer away), and a wrong answer that is the right note in another octave,
  for a note outside C3–C6, adds "If your keyboard doesn't reach down to E2, use its octave-down button (or Z on
  the computer keyboard)". *Alt:* keep play questions within C3–C6; a hint in every prompt; a "my keyboard's
  range" setting (maybe later, with M5's calibration).
- **Spelling a wrong played note:** a neighbouring letter only within a whole step of the expected note;
  further away the plainest spelling (C4 against A2, not B♯3).
- **Minor keys stay lower case** in feedback (DECISIONS M1), so sentences start "The key of b minor…" rather than
  capitalising the key name.

## 2026-12-13 · Live notes play without Tone's lookAhead (M2a review)
Reported by the user: a click before each note when playing the MIDI keyboard. The samples start cleanly (no
click; onset ~14 ms), but every note was scheduled at Tone.js's default "now + 0.1 s lookAhead", so the KeyStep's
own key noise came well before the sound. `noteOn`/`noteOff` now use `Tone.immediate()`. *Alt:* set the context's
`lookAhead` to 0 globally (would make the M5 metronome's scheduled clicks jittery).

## 2026-12-13 · M2 decisions (M2a: framework, SRS, interval drills)

Asked and decided by the user (§10b):
- **Exercises are pure; the UI draws them.** A generator returns a `Question` as plain data (prompt text, staff,
  sounds, answer kind) and checks an `Answer`; components in `ui/components/Drill/` draw prompts and inputs.
  Departs from PLAN §6's `render(q, mode): ReactNode`. *Alt:* `render()` on each exercise (exercises/ would import
  React). *Why:* generators and checking are tested without a DOM, and drill JSON only touches pure code.
- **One SRS item = drill × tier × mode** (PLAN §6 said drill × tier). Each session practises one mode; Practice
  today mixes modes by picking items. *Alt:* drill × tier with modes mixed in a session. *Why:* reading and hearing
  the same interval are different skills; a weak ear shouldn't hide behind strong reading.
- **M2 ships as two PRs.** M2a: framework, storage, SRS, Review due, Practice today, Playwright e2e, interval drills
  in all four modes (covers the acceptance test). M2b: note naming/writing, key signatures, scales, sight-reading,
  two-step spelling. v0.3.0 is tagged after M2b.

Agent decisions (flagged in the PR):
- **Sessions are pure state** (`exercises/framework/session.ts`): question *n* is generated from
  `seed ⊕ n`, so a session replays exactly from its plan; a repeat of the previous question is re-rolled.
- **Difficulty ramps within a session:** 4 right in a row → questions from the next tier; 2 misses in a row → back
  down, never below the starting tier. The SRS grade uses only the starting tier's questions, so a hard stretch
  doesn't count against the item being reviewed.
- **Grading a session for FSRS:** accuracy < 60% Again, < 80% Hard, < 95% Good, else Easy. The next tier opens at
  ≥ 85% accuracy, or ≥ 3 stretch questions at ≥ 75%. Tier 0 is always open; a locked tier can still be chosen on
  the drill page (it's a guide, not a gate).
- **FSRS setup:** ts-fsrs 6's `DefaultScheduler` with the **FSRS-6** model, short-term learning steps off, max
  interval 365 days, fuzz on. One review is a whole session, so minute-scale steps make no sense; FSRS-7 (the
  library default) brought a failed-then-passed session back the same day, FSRS-6 schedules whole days
  (3 → 14 → 57 days for Good). The old `fsrs()` API is deprecated in v6.
- **Practice today:** blocks of 8 questions, ~10 s per question (15 minutes ≈ 11 blocks); about 70% due reviews
  and 30% new material until weak spots arrive (M3; the plan's 50/30/20). New material comes in course order,
  rotating modes read → hear → write → play. The plan is fixed when practice starts.
- **Course order of drills:** book section, then an `order` field in the drill JSON, then id.
- **Interval drills:** augmented/diminished intervals are read and write only (by ear, A4 = d5 and A2 = m3).
  Unisons are left out (a harmonic unison can't be entered on the staff by clicking). Play mode needs the exact
  two notes (either order, together or one after the other); write mode checks spelling and says "right sound,
  wrong letter" when the sound is right. Answer buttons use the book's labels (+4, °5).
- **Storage, Dexie schema v2:** adds `srsItems`, `sessions` (one row per finished session; not in the original
  ARCHITECTURE list, useful for history and the Weak Spots trends), `attempts` (one per question) and `mistakes`
  (confusions). New tables only, so no upgrade code. A session is saved in one transaction.
- **Layering:** `srs/` and `state/` import *types* from `exercises/framework` (Mode, SessionSummary), the same
  type-only rule as for `io/` types.
- **`useNow()`** supplies "now" to components (React's purity lint forbids `Date.now()` during render); it ticks
  once a minute.
- **e2e:** Playwright runs against `vite preview` of a fresh build, with a fake Web MIDI device injected by an init
  script (`tests/e2e/fixtures.ts`). The pre-push hook runs it after `npm run check` (PLAN §10a), so contributors
  need `npx playwright install chromium` once.

## 2026-12-12 · Chord readings and shared key (M1 review)
Requested by the user before merging M1.
- **No omitted-5th readings when the notes form a complete chord.** B–D–F was also offered as "D°7/C♭ (5th
  omitted)". An omitted 5th is also only allowed when that 5th is perfect (dom7, maj7, m7, m(maj7)): in +7, ø7 and
  °7 the altered 5th defines the chord. When a reading does omit the 5th, the namer says "5th omitted" (for
  alternatives too).
- **Symmetric chords (°7, +) list only the roots that fit the key as well as the best one.** B–D–F–A♭: in C major
  B°7 and G♯°7/B (vii°7 of vi); in c minor just B°7. Written notes keep the reading that matches their spelling
  (E–G♯–B♯ stays E+). *Alt:* keep only the best root (would hide G♯°7/B, a real function in C).
- **Added-sixth chords (C6, Cm6)** are chord types, ranked after triads and sevenths, so C–E–G–A is Am7/C with C6
  as an alternative. No figured bass or Roman numeral (like sus chords). *Alt:* C6 first (the jazz reading).
- **New `keyStore`** (not persisted) holds the chosen and detected key; key detection moved from the Sandbox page
  into `app/wiring.ts`, so the dock's "Playing:" line spells with the same key as the Live Namer, on every page.
  Supersedes the M1 entries "the Sandbox's key choice is page state" and "the dock spells with C major
  conventions". *Alt:* pass the key down only within the Sandbox (the dock lives outside the page).

## 2026-12-12 · M1 decisions

Asked and decided by the user (§10b):
- **The engine is our own code; `tonal` is not added** (departs from PLAN §2/§4). *Alt:* tonal for scale/chord
  dictionaries only; wrap tonal broadly. *Why:* tonal's types don't carry our `Pitch` (letter + accidental +
  octave), and its chord detection isn't ranked the way the Live Namer needs. Spelling edge cases (double sharps,
  D♯ vs E♭ by key) are easier to get right in ~1,300 lines we control and test against the book.
- **Roman numerals: diatonic only in M1**, major and minor (minor includes the raised 6̂ and 7̂, so v/V and
  VII/vii° both work). Secondary functions, mixture, N6 and augmented sixths come in M6 with their chapters.
  Departs from the PLAN §4 function list for now. *Alt:* add secondary dominants now; everything now.
- **Inversions shown in figured bass** (V⁶₅, I⁶, IV⁶₄), not the book's early "V7/3rd" style (ch. 7–8 use that until
  figured bass in ch. 16). *Alt:* a setting; show both. Book fixtures keep the book's label as `bookRoman`.
- **StaffEntry and the computer-keyboard piano share letter keys by focus:** while a StaffEntry has focus, letters
  type note names and the QWERTY piano pauses. *Alt:* piano always wins; Shift+letter for note names.

Agent decisions (conventions, flagged in the M1 PR):
- **Book fixtures from answers only.** The book's practice questions are notation images (SVG outlines, not
  readable); the answers in Appendix A are text. Fixtures use answers that define their own question (a chord
  symbol's notes, a scale, ex. 3.4.4's text questions), or mark the part we derived (`derived`, `keyInferred`).
  Chapter 5's interval questions can't be reconstructed, so interval identification is covered by authored tests.
  Facts only; no book text is copied (GFDL, see SOURCES.md).
- **Chord symbols follow the book** (ch. 6.2, 8.4): F, Gm, D°, C+, Fsus4, Dm/F, G7, Bm7, Dø7, C♯°7. The book uses
  both "GΔ7" and "Emaj7" for major sevenths; we print **maj7** (clearer for beginners) and accept Δ7, M7 and maj7.
- **Roman numerals follow the book's ch. 7.1/8.3 marks** (° + ø, "M7" for major sevenths: IM7). With figured bass,
  the M stays on inverted major sevenths (IVM⁶₅) so the quality is never hidden, the same as ° and ø.
  *Alt:* drop the M when inverted (IV⁶₅), as some texts do.
- **Interval display in the book's style: "+4", "°5"**; code and drill data use "A4"/"d5". The book's answers use
  "+4"; it doesn't show a diminished abbreviation, so "°" matches its triad symbols.
- **Minor keys displayed in lower case** ("g♯ minor"), as the book does (ch. 3).
- **Chord ranking** (when notes fit several chords): exact spelling (staff input) → complete chords before ones
  missing a 5th → triads/sevenths before sus chords → most tones in the key → root in the bass → fewest
  accidentals. This makes symmetric chords (C+, dim7) and sus2/sus4 pairs come out as a theory teacher would name
  them in context. Only a seventh chord's 5th may be missing.
- **No key → C major's conventions** for spelling (PLAN §5 "or default to C"); the Sandbox supplies an auto-detected
  key (Krumhansl–Kessler profiles, `estimateKey`).
- **Fixtures live in `tests/fixtures/book/chNN.json`** (PLAN path) and run from `src/engine/book.test.ts` via
  `import.meta.glob`, so they're part of the normal test run and the engine coverage gate.

Agent decisions for notation and the Sandbox (small; flagged in the M1 PR):
- **VexFlow 5 via `vexflow/bravura`, loaded on demand.** That entry registers one music font (Bravura) instead of
  all six. `Staff` imports the renderer with a dynamic `import()`, so VexFlow (~475 KB gzipped) is a separate chunk
  fetched when a staff first appears. `build.chunkSizeWarningLimit` is raised to 1,100 KB for that chunk only being
  large; the main bundle is unchanged. *Alt:* the default `vexflow` entry (all fonts); importing it eagerly.
- **Notation decisions live in the engine** (`notation.ts`: positions, accidentals to print, grand-staff split);
  `renderStaff.ts` only translates them into VexFlow objects. Consistent with "no theory in components".
- **Staff accessibility:** the SVG is hidden from assistive tech; the wrapper is `role="img"` with a text
  description ("Treble staff, B♭ major: E♭4 G4 (selected)"). Marks (selected/correct/wrong) are coloured *and* named
  in that text, so colour isn't the only signal (PLAN §10).
- **Notes ink uses `currentColor`**, so the staff follows light/dark without redrawing; mark colours are read from
  the CSS tokens at draw time (and redrawn on theme change).
- **StaffEntry model:** a sequence of columns (a note or chord each), whole notes until rhythm arrives in M5.
  Clicking a line enters the key signature's note there; a letter key enters the *nearest* note with that letter
  (like LilyPond's relative mode); played notes come in as chord-capture events and fill a new column. Keys:
  # / = sharpen, - flatten (b is the note B), N natural, R respell, Space next column, Alt+↑/↓ pick a note in a
  chord, Cmd/Ctrl+Z undo. Editing is a pure reducer, so the rules are unit-tested.
- **StaffEntry receives played notes while it's focused, or while focus is in the piano dock and it was the
  last entry focused** (clicking dock buttons would otherwise disconnect it). The on-screen piano already doesn't
  take focus.
- **The Sandbox's key choice is page state, not persisted.** *Alt:* a persisted setting (would touch the
  settings schema; easy to add later if wanted).
- **The M0 Sandbox readouts (held / last chord / last melody) were replaced by the Live Namer.** Chord and
  melody capture are still visible in the MIDI monitor on the Settings page.
- **The dock's "Playing:" line uses the engine's spelling** (`spellNotes`, C major conventions, chord-aware)
  instead of M0's sharps-only names, so it no longer says D♯ while the staff shows E♭.
- **Tests use a fake staff renderer** (`src/test/fakeStaffRenderer.ts`, mocked in `setup.ts`): jsdom can't measure
  music fonts. It reports a fixed layout, so click-to-enter is tested; real drawing is checked in a browser
  (screenshots in the PR) and will get Playwright coverage in M2.

## 2026-12-12 · Dependabot skips TypeScript major versions
- **`.github/dependabot.yml` ignores semver-major updates of `typescript`.** Dependabot opened a TS 7 bump right
  after M0 merged; it would break linting, because typescript-eslint supports `<6.1` only (see the M0 entry on
  pinning TS 6.0). Minor and patch updates still come through. *Alt:* close each TS 7 PR by hand (it reopens on
  every new 7.x release). **Undo when** typescript-eslint supports TS 7: delete the `ignore` block.

## 2026-12-12 · Audio unlocking fixes (M0 review)
Requested by the user before merging M0.
- **Visible "turn on sound" prompt for MIDI-only use.** MIDI messages aren't user gestures, so audio can't start
  from them. When a MIDI note arrives while audio is locked (or failed to start) and "Play sound" is on,
  `wiring.ts` sets `inputStore.soundBlocked` and the piano dock shows `SoundPrompt` ("click anywhere or press any
  key", plus a button). It's in the dock because the dock is on every page. *Alt:* header badge (less visible),
  modal (blocks the page). It hides as soon as audio starts.
- **Preload Tone.js after the first render** (`requestIdleCallback`, 200 ms timeout fallback for Safari) without
  starting the context; `unlock()` is a non-async function that calls `Tone.start()` synchronously when the module
  is loaded. *Alt:* import Tone eagerly in the main bundle (+~80 KB gzip on first load); rely on Chrome's
  transient-activation window after an `await` (not guaranteed in other browsers).
- **Queue notes played before audio is ready**; play them once ready if still held, drop them if released. This
  makes the unlocking click or key press audible without playing stale notes late.
- **Load the piano samples at preload time, and wait up to 1 s for them instead of playing the synth at once.**
  After the first fix, the first note after a reload played on the triangle-wave synth (samples only started
  loading at unlock), and the user heard it as a different note. Measured in Chrome it was the right pitch (C4,
  261 Hz) but a different timbre. Now the `Sampler` is created in `preload()` (decoding works while the
  `AudioContext` is suspended), so the first note is piano, which was verified by its 2nd harmonic in Chrome.
  Notes wait up to `SAMPLE_WAIT_MS` (1 s) after audio starts. After that, or if the samples fail, the synth plays.
  *Alt:* synth immediately (timbre jump), no synth at all (silence if samples fail).
- **The gesture listener stays installed until audio has started**, so a failed start retries on the next click.
- **CI `push` trigger limited to `main`.** PR branches run CI via `pull_request` only (once per commit instead of
  twice). Branches without a PR can be checked with `workflow_dispatch`. *Trade-off:* pushing a branch no longer
  runs CI until a PR is opened.

## 2026-12-12 · M0 decisions

Asked and decided by the user (§10b):
- **Node 26 LTS** in `.nvmrc` (CI reads it). *Alt:* Node 24 LTS. *Why:* current LTS, longest support. Installed
  locally with asdf (`asdf set nodejs 26.15.0`, which writes a `.tool-versions` that is git-ignored; `.nvmrc` is the source of truth).
- **Dexie** for IndexedDB (PLAN §2 left `idb-keyval` or `dexie` open). *Alt:* idb-keyval (too thin for M2's
  queries), `idb` (hand-written migrations). *Why:* indexes, queries and versioned migrations built in.
- **Test dependencies beyond §2:** `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`
  (DOM matchers), `jsdom`, `fake-indexeddb`, `@vitest/coverage-v8`. All dev-only. *Alt:* happy-dom; pure-logic tests
  only. *Why:* M0 is mostly IO/UI code; the 70% overall coverage gate needs component tests.
- **React Router in data mode** (`createBrowserRouter`). *Alt:* framework mode (Vite plugin, file routes, SSR).
  *Why:* plain SPA, no extra build plugin, fits the static zip release.
- **Piano samples:** the Tone.js redistribution of Salamander Grand Piano (CC BY 3.0, Alexander Holm): 30 MP3s,
  A0–C8 every minor third, 2.0 MB, committed under `public/samples/piano/` with `ATTRIBUTION.md`.
  *Alt:* reduced range; synth only.
- **Licenses confirmed:** MIT for code, CC BY-SA 4.0 for lesson content; copyright holder "Undertone contributors".
- **M0 scope of MidiService (deviation from §5):** devices, hot-plug, held notes, sustain, chord capture (both
  modes) and sequence capture are built. **Latency calibration moves to M5** (rhythm) and **MIDI output to M3**
  (with MIDI export), where they're first used. *Alt:* everything now; minimal now.

Agent decisions (small or forced; flagged in the M0 PR):
- **TypeScript pinned to `~6.0`, not 7.** TS 7 (the native compiler) is npm `latest`, but typescript-eslint 8.75
  supports `<6.1`. Upgrade when typescript-eslint supports 7.
- **Event model: added a `sustain` NoteEvent** (additive). The pedal changes what's sounding, so the monitor and
  audio need to see it.
- **Composition root `src/app/`** (`wiring.ts`, `router.tsx`, services context). ARCHITECTURE said "services write to
  stores"; instead services expose events/state and `wiring.ts` writes the stores. *Why:* MidiService and
  AudioService stay free of Zustand and are tested with fakes; one place shows the whole data flow.
- **`state/` imports type-only definitions from `io/`** (`CaptureMode`, `MidiDeviceInfo`, `AudioStatus`). No runtime
  dependency.
- **Held vs. sounding notes.** `held` = keys physically down; `sounding` = held + pedal-sustained. Chord capture uses
  `held`, so the pedal doesn't merge chords; the keyboard and audio follow `sounding`.
- **Hold-mode chord capture only fires after a note is added**, never while lifting fingers off (otherwise
  releasing C–E–G would submit C–E, then C). The same chord can be submitted again after a full release.
- **Latch mode** applies to the on-screen piano and computer keyboard; MIDI hardware keeps normal chord capture.
  Submit emits a `chord` event and releases the keys.
- **Notes held by two sources** (e.g. KeyStep + mouse on the same key) are tracked per source and released only
  when all sources let go.
- **Remembered MIDI device missing → listen to all inputs** (and say so in Settings), rather than hearing nothing.
  Default selection is "All connected devices".
- **Computer keyboard:** matched by `KeyboardEvent.code` (layout-independent); extended the plan's A–K mapping with
  O, L, P, ; (DAW convention). Ignored in text fields, with Cmd/Ctrl/Alt, and on key repeat. Toggle in Settings.
- **On-screen keyboard:** full 88 keys, scrollable, opening at C3 (KeyStep 37 default range); follows played notes and
  the computer-keyboard octave.
- **"Play sound for my keyboard" defaults to on** (the KeyStep has no speaker) and applies to all input sources.
- **`src/engine/midi.ts` added in M0** (sharp-spelled names, middle-C check) so components don't hold theory logic.
  Proper spelling comes in M1 (`pitch.ts`, `spelling.ts`).
- **Unit tests sit next to the code** (`*.test.ts`); `tests/` is reserved for book fixtures (M1) and e2e (M2).
  Test helpers live in `src/test/`.
- **Prettier ignores `docs/**/*.md`** to keep hand-written docs' formatting (it would re-pad every table and restyle
  emphasis). README and CHANGELOG are still formatted.
- **Audio `unlock()` never rejects**: if Tone.js can't start, the status becomes `unavailable` and a later click retries.
- **Release zip uses `npx serve -s`** (SPA fallback, so reloading `/settings` works). Tags with a hyphen
  (e.g. `v0.0.1-test`) are published as pre-releases.

## 2026-12-12 · Initial plan agreed
- Web app (Vite + React + TypeScript), run locally; hosting is a roadmap item.
- Styling: CSS Modules (Tailwind rejected: gets messy as apps grow). State: Zustand (vs. React context: fast MIDI updates).
- Lesson content CC BY-SA 4.0, code MIT; Puget Sound book is the backbone, used for structure and links only (see SOURCES.md).
- Name: Undertone.
