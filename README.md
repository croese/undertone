<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <img alt="Undertone" src="docs/assets/logo-light.svg" width="400">
</picture>

[![CI](https://github.com/croese/undertone/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/croese/undertone/actions/workflows/ci.yml)

An interactive app for learning music theory, run locally or online, through reading, writing, hearing and playing,
with MIDI keyboard support. It follows the curriculum of
[_Music Theory for the 21st-Century Classroom_](https://musictheory.pugetsound.edu/mt21c/MusicTheory.html)
by Robert Hutchinson.

> 🚧 Work in progress: milestones 0–10 are in place, with lessons for all 35 chapters. See [`docs/PLAN.md`](docs/PLAN.md)
> for the plan and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the design.

## Run it

Requires Node.js 26 (see `.nvmrc`). Chrome or Edge for MIDI keyboards; everything else works in any modern
browser.

```sh
npm install
npm run dev          # http://localhost:5173
```

Or use it online, with nothing to install: **<https://undertone.ethas.net/>** (progress is still saved only in
your browser, separately for each web address: if you used <https://undertone-rho.vercel.app/> before, move your
progress with Settings → Backup).

Production build: `npm run build && npm run preview`. Or download a release zip from
[Releases](https://github.com/croese/undertone/releases) and follow its `HOW-TO-RUN.txt`.

## What to try (since 0.12.0)

- **Half and whole steps** (_Drills_ → Chapter 2): name, write, hear and play them.
- **Major key signatures** (_Course_ → Chapter 2): play the two endings from "Ode to Joy" and hear which one is home.
- **Minor scales** (_Course_ → Chapter 3): play "Frère Jacques" in major, then in minor.
- **Relative and parallel keys** (_Drills_ → Chapter 3): name the other key, or write its signature.
- **Minor scale forms** (_Drills_ → Chapter 3), the last level: the scales coming down.
- **Meter** (_Course_ → Chapter 4): conduct along, then play "My Bonnie" with its pickup, and hear 5/8 and 7/8.
- **Tuplets** (_Course_ → Chapter 4): the same eighths, straight and then swung.
- **Note and rest values** (_Drills_ → Chapter 4): name them on sight, and match each note with its rest.
- **Introduction to intervals** (_Course_ → Chapter 5): hear which intervals are restful and which are tense.
- **Identifying intervals** (_Course_ → Chapter 5): name an interval by ear, with the openings of three tunes.
- **Interval size** and **Inverting intervals** (_Drills_ → Chapter 5): count the letters, then turn intervals upside down.
- **Lead-sheet symbols** (_Course_ → Chapter 6): play "Amazing Grace" with its chords.
- **Analyzing chords** (_Drills_ → Chapter 6): find the root of a chord spread over two staves, then name it.
- **Sus chords** (_Drills_ → Chapter 6), hear: tell sus2 from sus4 by the first step up.

## What to try (0.12.0)

- **Performance markings** (_Course_ → Chapter 4, the last lesson): press Play on the examples and follow the signs. Then try
  the drill.
- **Chapter 1** (_Course_): _8va_ in "Octave registers", and accidentals inside a bar in "Accidentals".
- **Enharmonic names** (_Drills_ → Chapter 1): choose another name for a note, or write it.

## What to try (milestone 10)

- **Harmonic dictation** (_Course_ → Chapter 9, the last lesson): a three-step method for writing down chords by ear.
- **Harmonic dictation** (_Drills_ → Chapter 9): write or play the bass line, pick the numerals with the mouse or the number
  keys, then Check.

## What to try (milestone 9, part 4)

- **Tone rows** (_Sandbox_): type a twelve-tone row, play one in or draw one at random. Choose any label on the matrix to
  see and hear that form, and save it as MIDI.
- **Serialism** (_Course_ → Chapter 34): six lessons, from the 48 forms to rows with a pattern inside.
- **Minimalism** (_Course_ → Chapter 35): add notes to a pattern one at a time, then slide two players out of phase.
- **Naming row forms**, **Writing row forms** and **Minimalist processes** (_Drills_).

## What to try (milestone 9, part 3)

- **Pitch-class sets** (_Sandbox_): hold a few notes, or click them on the clock, and read off the normal form, prime
  form, interval vector and Forte number, with the working. Then transpose or invert the set and watch the shape turn.
- **Set theory** (_Course_ → Chapter 33): seven lessons, from notes as numbers to TₙI, and a table of all 208 set classes.
- **Normal and prime form**, **Interval vectors and set classes** and **Transposing and inverting sets** (_Drills_):
  type the numbers, or play the last one on your keyboard.

## What to try (milestone 9, part 2)

- **Which scale fits which chord** (_Course_ → Chapter 31): type a chord such as `Fm7` or `B7(#9,#5)`, see its scale
  worked out step by step, and play each scale that fits over the chord.
- **Standard chord progressions** (_Course_ → Chapter 31): hear a tritone substitution, then a 12-bar jazz blues, in
  any key.
- **Impressionism**, **Quartal harmony** and **Polychords** (_Course_ → Chapter 32): slide a ninth chord along a melody,
  stack a key's notes in 4ths or 5ths, and put one chord over another.
- **Jazz progressions**, **Jazz scales and chord-scales** and **Planing, stacked chords and polychords** (_Drills_).

## What to try (milestone 9, part 1)

- **Jazz chord symbols** (_Course_ → Chapter 31): type a symbol such as `F#m11` or `C7(#9)` and see and hear its
  notes, numbered from the root. "The jazz chord list" has every chord in the chapter.
- **Guide tones and voicings** (_Course_ → Chapter 31): take ii–V–I through any key as guide tones, spread or close
  voicings, and watch the 3rds and 7ths trade places.
- **Jazz chord symbols** and **Guide tones and jazz voicings** (_Drills_ → Chapter 31): name, write, play and hear
  them.
- **Live Namer** (_Sandbox_): turn on "Jazz chords" and play C–E–B♭–D–A.

## What to try (milestone 8, part 4)

- **Binary and ternary forms** (_Course_ → Chapter 24): each lesson plays an original piece, repeats included,
  with the score under the timeline; click a section to hear it alone. "Ternary form" ends with a compound ternary on a minuet and trio's plan,
  and "Rounded binary or ternary?" puts the two side by side.
- **Sonata and rondo forms** (_Course_ → Chapter 25): miniature sonatas and rondos to play, and real works (Mozart,
  Park, Beethoven) laid out bar by bar, with their scores a click away on IMSLP.
- **Binary and ternary forms** (_Drills_ → Chapter 24): sectional or continuous? Rounded binary or ternary? By the
  score or by ear.
- **Sonata and rondo forms** (_Drills_ → Chapter 25): name the form from its plan, or by listening; in which key
  is the episode?

## What to try (milestone 8, part 3)

- **Accompaniments** (_Course_ → Chapter 14): each pattern is on a staff and on a step grid that lights up as it
  plays. "Block-chord accompaniments" and "The son clave" end with the pattern player: switch patterns and
  progressions, slow it down, mute the drums.
- **Contrast** (_Course_ → Chapter 15): "The elements of music" plays the same tune twice with one thing changed;
  the rondo and pop-song lessons compare whole sections. Click a section on the timeline to hear it.
- **Accompaniment patterns** (_Drills_ → Chapter 14): name the pattern from the staff and grid, or by ear.
- **Contrast between sections** (_Drills_ → Chapter 15): which element changes in the second section?

## What to try (milestone 8, part 2)

- **Periods** (_Course_ → Chapter 13): press ▶ under a phrase diagram and watch the timeline follow the phrases
  and cadences; click a phrase on the timeline to hear only it. "Elision" shows two phrases sharing a bar.
- **Pop forms** (_Course_ → Chapter 12): each lesson plays an original sketch with chords, bass and melody; the
  chord chart marks the bar sounding. Click a section to hear it alone. Try the 12-bar blues.
- **Phrases in combination** (_Drills_ → Chapter 13): which cadence ends the phrase, then which form the phrases
  make, by eye or by ear.
- **Form in popular music** (_Drills_ → Chapter 12): AABA, ABAC or a blues? Simple or contrasting verse–chorus?
  Is the section open or closed?

## What to try (milestone 8, part 1)

- **Non-chord tones** (_Course_ → Chapter 10): each lesson shows a melody over chords with its non-chord tones
  labelled and explained; press Play to hear it. In "Incomplete neighbours", name the tones in "Your turn", then
  press "Show the analysis".
- **Melodic alteration** (_Course_ → Chapter 11): Bach's motive and its inversion; then the motive transformer:
  pick a motive and an alteration (try "Real inversion (exact intervals)" against the tonal one) and hear both.
- **Non-chord tones in a melody** (_Drills_ → Chapter 10): name the marked note, name the one non-chord tone by
  ear, or write a given one into the gap.
- **Motive alterations** (_Drills_ → Chapter 11): how is the later version altered? Or write its inversion,
  retrograde, augmentation or diminution.

## What to try (milestone 7, part 4)

- **Invention expositions** (_Course_ → Chapter 30 → Invention expositions): pick a theme and hear the four-bar
  I–I–V–V–I plan built from it. Turn off "Bass lands on 5̂, then 1̂" or, in a minor key, "Raised 6th and 7th
  under V" to hear what each adjustment fixes.
- **Fugue analysis** (the next lesson): subjects with their answers, the notes a tonal answer changes marked, and
  the opening of Bach's C minor fugue. In "Your turn", work the answer out, then press "Show the answer".
- **Fugue answers** (_Drills_ → Chapter 30): real or tonal, by eye or by ear, or write the answer yourself. The
  subjects move to keys up to three or four sharps or flats.

## What to try (milestone 7, part 3)

- **Species counterpoint** (_Sandbox_ → Counterpoint): choose a cantus firmus (Fux's, or one in a major or minor
  key), a species and a side, then write a line against it: click, type letters or play it in, one note at a
  time. Every broken rule is marked and explained as you write; "Show a solution" writes a correct one, and Play
  sounds both parts.
- **Chapter 30.1–30.6** (_Course_): 6 lessons: species counterpoint, first to fourth species (each with an example
  to fix and one to write), and florid counterpoint.
- **Counterpoint drills** (_Drills_ → Chapter 30): write a counterpoint in each species, or find the rule one breaks.
- **Placement test**: now goes on into chapter 30.

## What to try (milestone 7, part 2)

- **Non-chord tones in four parts** (_Course_ → Chapter 28, and _Sandbox_ → Four parts): select a note and choose
  a passing tone, neighbour, suspension, appoggiatura and more from the ones that fit; the app writes it as two
  eighths, the checker catches parallels and clashes it makes, and Play sounds each voice's own line.
- **Chapters 28–29** (_Course_): 7 lessons: non-chord tones in four parts (parallels they hide, how to add them),
  and voice leading secondary dominants, borrowed chords, the Neapolitan and augmented sixths. The checker knows
  their tendency tones: ♭2̂ falls, an augmented sixth spreads to the octave.
- **Drills** (_Drills_ → Chapters 28–29): add non-chord tones to a given progression, find the non-chord tone
  that breaks a rule, and four-part writing with chromatic chords.
- **Placement test**: now goes on into chapters 28–29.

## What to try (milestone 7, part 1)

- **Four-part checker** (_Sandbox_ → Four parts): write soprano, alto, tenor and bass on a grand staff. Play a
  chord on your keyboard (or click, or type letters): notes get voices by register; select one and press
  Shift+1–4 to move it to another voice. Every parallel, spacing, doubling and resolution mistake is marked and
  explained as you write.
- **Chapters 26–27** (_Course_): 14 lessons on voice leading: types of motion, parallel 5ths and octaves, ranges
  and melody, spacing, root-position, first- and second-inversion triads, six-four chords, doubling, and seventh
  chords (the 7th falls, V⁷–I strict and free, vii°⁷). Most end with a progression to write or fix in the checker.
- **Four-part drills** (_Drills_ → Chapters 26–27): realize a progression (write it, or play it in, the bass given
  at first), find the broken rule, and hear which of two versions has parallels.
- **Placement test**: now goes on into chapters 26–27.

## What to try (milestone 6, part 3)

- **Chapters 22–23** (_Course_): 10 lessons on modulation: tonicization or modulation, closely related keys,
  diatonic and chromatic pivot chords, finding the new key, modulation without a pivot, and enharmonic modulation
  (V⁷ = Ger⁺⁶, the diminished seventh in four keys, the augmented triad in three).
- **Pivot-chord finder** (lessons 22.4, 22.6, 23.2, 23.3): pick two keys and see every chord they share, hear a
  modulation through it, and open it in the progression builder.
- **Progression builder** (_Sandbox_ → Progressions): change key on the way. Type `C: I G: vi=ii V7 I` (a key
  name and a colon, minor in lower case; a pivot as old=new).
- **Modulation drills** (_Drills_ → Chapters 22–23): closely related keys (read, and write a signature), find the
  new key or the pivot, hear where a modulation went, and enharmonic pivots.
- **Placement test**: now goes on into chapters 22–23.

## What to try (milestone 6, part 2)

- **Chapters 19–21** (_Course_): 14 lessons on mode mixture, the Picardy third, the Neapolitan and augmented
  sixth chords. Try the **borrow palette** (19.1: a major key's chords beside the ones it borrows from minor), the
  **Neapolitan in a cadence** (20.1) and the **augmented-sixth builder** (21.1–21.2: build It, Fr and Ger, then
  hear the German sixth as V⁷ of ♭II).
- **Chromatic drills** (_Drills_ → Chapters 19–21): borrowed chords, the Picardy third by ear, the Neapolitan,
  augmented sixths and "which chromatic chord?", in read, write, play and hear modes.
- **Melodic dictation** (_Drills_ → Chapter 4): after a cadence, write the melody you hear. Later levels add its
  rhythm: type a note (A–G), then its value (3–7). Or choose Play and play it back on your keyboard.
- **Live Namer and progression builder** (_Sandbox_): play F–A♭–D♭ in C major and it says N⁶; type
  `I Ger+6 I6/4 V I` and play it.
- **Placement test**: now goes on into chapters 19–21.

## What to try (milestone 6, part 1)

- **Chapters 9 and 16–18** (_Course_): 20 harmony lessons. Try the **harmonic flowchart** (lesson 9.4: click
  chords and watch which ones usually come next), the **figures converter** (16.1–16.2) and the **tonicization
  visualizer** (17.1–17.2 and 18.1: pick a chord to tonicize and see the secondary chord built step by step).
- **Progression builder** (_Sandbox_ → Progressions): type `I vi ii6 V7 I`, add chords from the palette, or tick
  "Add each chord as I let go" and play chords on your keyboard. Change the key, press Play, change the tempo,
  then save it with **MIDI** (or drag that button into a DAW).
- **Harmony drills** (_Drills_ → Chapters 9, 16–18): function, complete-the-progression, progressions by ear,
  figured bass (read and realize on the grand staff), six-fours, and secondary chords in read, write, play and
  hear modes.
- **Live Namer** (_Sandbox_): play D–F♯–A–C in C major and it says V7/V; play B♭–D–F and it says ♭VII.
- **Placement test**: now goes on into chapters 9 and 16–18, one question per lesson.

## What to try (milestone 5, part 2)

- **Tap the rhythm** (_Drills_ → Chapter 4 → Tap what you see): press Start or the space bar, listen to the
  count-in, then tap on the space bar or a MIDI key. The feedback shows each tap on a timeline.
- **Tap it back** (Chapter 4): hear a rhythm, then tap it back.
- **Calibrate tap timing** (_Settings_ → Tap timing): tap along with 16 clicks; the measured delay is taken off
  every tap. The tapping drills link to it.
- **Write rhythms**: _Finish the bar_ and _Rewrite it clearly_ use a rhythm staff. Pick a value with the palette or
  the keys 3–7 (16th to whole), `.` adds a dot, `0` a rest, `T` a tie and `U` a triplet; the count below says when
  the bar is full.
- **Rhythmic dictation**: hear a rhythm and write it.
- **Placement test** (Home or _Course_): now includes one question for each chapter 4 lesson.

## What to try (milestone 5, part 1)

- **Chapter 4 lessons** (_Course_ → Chapter 4): time signatures, note and rest values, dots and ties, meter,
  tuplets and writing rhythms clearly. Every rhythm on the page has a ▶ Play button that counts in a bar first.
- **Metronome** (in the lessons): pick a time signature and tempo, turn on "Click the divisions too", and count
  along. The first click of each bar is higher.
- **Rhythm drills** (_Drills_ → Chapter 4): count beats, find the note for tied notes, name a triplet's length,
  name the meter by sight and by ear (6/8 or 3/4?), pick the time signature for two bars drawn without it, spot
  what's wrong with a bar, and pick the rhythm you heard from three notated ones.

## What to try (milestone 4, part 2)

- **Lessons for chapters 6–8**: triads, lead-sheet symbols, inversions, sus chords, Roman numerals, diatonic chords
  in major and minor, cadences and seventh chords. New widgets: a chord explorer (pick a quality and inversion),
  a live chord namer for what you play, the diatonic chords of any key, and a cadence player. A new **sus chords**
  drill (chapter 6).
- **Placement test** (_Course_ → "Take the placement test", or the "New here?" card on a fresh Home): a few
  questions per lesson. Lessons you pass show **Placed out** and count as done, and their drills join your reviews
  about three weeks out. Try answering a chapter right and the next one wrong: it stops there.
- **Custom sets** (_Drills_ → "Make a custom set", or "Start a custom set with this drill" on a drill page): pick
  drills, levels and modes, then run the set like Practice today. Export a set as a file and import it in another
  browser.
- **Clear progress** (_Settings_ → Clear progress): start over, keeping your settings or not, after an offer to
  download a backup first. **Reset this drill…** on a drill page forgets just that drill.

## What to try (milestone 4, part 1)

- **Course** (_Course_ in the menu): the book's chapters with their lessons and drills, and how far you've got
  (lessons started and done, how well each drill has stuck). Chapters 1, 2, 3 and 5 have lessons; the rest say
  which milestone brings them.
- **Lessons**: one per book section, with worked examples on the staff (click ▶ to hear them), shortcuts, common
  mistakes, a "deeper dive", an interactive widget (play notes, build scales, explore key signatures and intervals)
  and a five-question try-it that marks the lesson done. Each links to the book section and to other free books.
- **Backup** (_Settings_ → Backup): download your progress as a file, and restore it here or in another browser,
  merging with what's there or replacing it. Home reminds you if you haven't backed up in a month.

## What to try (milestone 3, part 2)

- **Weak spots** (_Weak spots_ in the menu): make a few mistakes in any drill, then see them here, grouped by topic
  with a six-week trend. **Practise** runs a short drill with just the two answers you mixed up; it doesn't touch
  your review schedule, and 90% or better clears the weak spot. _Practice today_ now includes them (about 50%
  reviews, 30% weak spots, 20% new).
- **MIDI export**: the ⬇ MIDI button on drill questions and answers, the Live Namer (the last chord you held), the
  circle of fifths and the chord ladder. Click to save a .mid file, or drag the button into your DAW (Chrome and
  Edge). In the Sandbox, **Record** what you play and save the take.
- **MIDI output** (_Settings_ → MIDI output): pick a device (for a DAW on the same computer, a virtual port such as
  the IAC Driver on macOS), a channel, and whether questions and widgets play on the built-in piano, MIDI or both.
  "Also send what I play" echoes your keyboard too.
- **Your progress** (_Settings_): Undertone asks the browser to keep its data after your first session; this shows
  whether it does.

## What to try (milestone 3, part 1)

- **Chords** (_Drills_, chapters 6 and 8): triads and seventh chords by quality, inversion and lead-sheet symbol.
  Name them on the staff or by ear, write them, play them. Wrong answers explain the stacked 3rds, the spelling
  ("G♭ sounds right, but this chord spells it F♯") or the bass note.
- **Roman numerals** (chapters 7–8): name, write and play diatonic chords in major and minor keys, with inversion
  figures (V⁶₅).
- **Functional ear training**: a cadence sets up a new key, then a chord or a single note plays; name its Roman
  numeral or scale degree. "Without the cadence" replays just the question. In play mode, find the degree yourself.
- **Cadences**: perfect and imperfect authentic, half, plagal and deceptive, on a grand staff and by ear.
- **Sandbox tabs**: a clickable **circle of fifths** (choose a key, hear it, see its signature) and the
  **chord ladder** (the seven chords of the key, triads or sevenths; click to hear).

## What to try (milestone 2, part 2)

- **Note reading** (_Drills_, chapter 1): name notes in treble, bass, alto and tenor clef (press the letter key),
  name the octave (middle C = C4), write notes on the staff, and play them. Levels add ledger lines, accidentals
  and a target time: a right answer slower than the target counts half, and the summary shows your typical time.
- **Key signatures** (chapters 2–3): name the key from its signature, or write one: click lines and spaces, or type
  the letters (<kbd>b</kbd> <kbd>b</kbd> <kbd>e</kbd> = B♭ E♭; <kbd>#</kbd> <kbd>f</kbd> <kbd>c</kbd> = F♯ C♯).
  Feedback says what's off: order, line or space, sharps vs. flats, or how many.
- **Scales**: write major and minor scales on the staff, play them, and tell natural, harmonic and melodic minor
  apart by sight and by ear.
- **Sight-reading**: play what's on the staff, from single notes up to short melodies in a key and triads.
- **Low notes**: play questions scroll the on-screen piano to the right octaves; if you play the right note an
  octave off because your keyboard doesn't reach, the feedback points to its octave buttons.
- **Spelling buttons** when writing on the staff: select or play a note and pick how it's spelled (G♯ | A♭).

## What to try (milestone 2, part 1)

- **Interval drills** (_Drills_): five drills from chapter 5, each in up to four modes: **Read** (name the interval
  on the staff), **Write** (add the note on the staff), **Hear** (name what you hear) and **Play** (play both notes
  on your keyboard, together or one after the other). Number keys pick answers; <kbd>Enter</kbd> checks a written
  answer and moves on. Wrong answers explain why ("E F G = 3 letter names → a 3rd; 4 half steps → major") and show
  the right notes on the staff.
- **Spaced repetition.** Each drill, level and mode is scheduled on its own. Finish a session to see its rating and
  next review date; do well (85%+) to unlock the next level. Four right in a row and the session stretches into
  the next level for a while.
- **Practice today** (_Home_ or _Practice_): a mixed session of reviews that are due plus new material, rotating
  modes. **Review due** runs just the reviews.

## What to try (milestone 1)

- **Live Namer** (_Sandbox_): hold notes (MIDI keyboard, on-screen piano, computer keys or latch). They appear on
  a grand staff, spelled for the key, with their name: one note and its scale degree, an interval, or a chord
  symbol with its inversion and Roman numeral (figured bass, e.g. V⁶₅). Ambiguous chords list other readings
  (try C–D–G: Csus2 or Gsus4/C; C–E–G–A: Am7/C or C6). The dock's "Playing:" line spells with the same key.
- **Spelling follows the key.** Choose _B♭ major_ and hold E♭–G–B♭: "E♭ — IV". Choose _g♯ minor_ and hold the
  same keys: D♯–F𝄪–A♯, "D♯ — V". Leave the key on _Auto_ and play a few phrases: it detects the key.
- **Write on the staff** (_Sandbox_, below the namer): click lines and spaces, or focus it and type
  <kbd>A</kbd>–<kbd>G</kbd>; <kbd>↑</kbd>/<kbd>↓</kbd> move the selected note, <kbd>#</kbd> and <kbd>-</kbd> add
  accidentals, <kbd>R</kbd> respells, <kbd>Space</kbd> starts the next chord, <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>Z</kbd>
  undoes. Play a chord while it's focused to write it. The last chord you write is named.

## What to try (milestone 0)

- **Play without any hardware.** Click or tap the piano at the bottom of every page, or use the computer
  keyboard: <kbd>A</kbd> is middle C, the row <kbd>A</kbd>–<kbd>;</kbd> plays white keys, <kbd>W</kbd>
  <kbd>E</kbd> <kbd>T</kbd> <kbd>Y</kbd> <kbd>U</kbd> <kbd>O</kbd> <kbd>P</kbd> play black keys, <kbd>Z</kbd>/<kbd>X</kbd>
  change octave. The first click or key press turns sound on.
- **Plug in a MIDI keyboard** (e.g. Arturia KeyStep 37) in Chrome/Edge: keys light up and play. Pick the
  device, watch the live MIDI monitor and run the "press middle C" check in **Settings**.
- **Latch mode** (on-screen piano and computer keys): turn on _Latch_, click or type keys to build a chord, press
  <kbd>Enter</kbd> (or Submit). A MIDI keyboard isn't affected by latch: just hold the chord.
- **MIDI monitor** (_Settings_): see each event, including what chord and melody capture recorded. Switch chord
  capture between _on release_ and _on hold_ there.
- **Sustain pedal:** released notes stay lit (lighter) while the pedal is down.

## Development

| Command                           | What it does                                                             |
| --------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                     | Dev server with hot reload                                               |
| `npm run check`                   | The full gate: lint, format check, typecheck, tests with coverage, build |
| `npm test` / `npm run test:watch` | Unit tests (Vitest)                                                      |
| `npm run lint` / `npm run format` | ESLint / Prettier (write)                                                |

Git hooks (husky) run fast checks on commit and the full gate on push; commits follow
[Conventional Commits](https://www.conventionalcommits.org/). CI runs the same scripts on every push.
Details: [`docs/guides/ci-cd.md`](docs/guides/ci-cd.md) and [`docs/guides/testing.md`](docs/guides/testing.md).
Coding agents start at [`AGENTS.md`](AGENTS.md).

## Licenses

- **Code:** [MIT](LICENSE).
- **Lesson content** (`src/content/`): [CC BY-SA 4.0](src/content/LICENSE). ShareAlike is required
  because lessons adapt material from _Open Music Theory_ and Wikipedia (both CC BY-SA). Sources and
  what each license allows: [`docs/SOURCES.md`](docs/SOURCES.md).
- **Piano samples:** Salamander Grand Piano by Alexander Holm, CC BY 3.0. See
  [`public/samples/piano/ATTRIBUTION.md`](public/samples/piano/ATTRIBUTION.md).
