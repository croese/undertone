# Exercises: generators, drill JSON, sessions and spaced repetition

## 1. What it does
Drills ask questions in four modes (**read** a staff, **write** on a staff, **hear** a sound, **play** on a
keyboard), give specific feedback, run in sessions, and come back for review on a spaced-repetition schedule.
See [ARCHITECTURE §3 Exercises](../ARCHITECTURE.md#exercises-srcexercises) and
[§3 SRS](../ARCHITECTURE.md#srs-progress-and-mistakes-srcsrs-srcstate). Built in M2 (M2a: framework and
intervals; M2b: notes, key signatures, scales, sight-reading).

## 2. How it works

**Four layers, one direction:**
```
content/drills/*.json ──▶ exercises/ (pure) ──▶ ui/components/Drill/ (React) ──▶ srs/ + state/progressStore ──▶ IndexedDB
 drill data               generate · check · session     draw prompt, input, feedback    grade · schedule · save
```

**Generators** ([`src/exercises/generators/`](../../src/exercises/generators/)) are the code for one question type:
`note` (name, octave, write, play a single note), `enharmonic` (its other names), `step` (half and whole steps), `marking` (performance markings), `keySignature`, `keyRelation` (relative and parallel keys), `scale`, `interval`, `intervalSize`, `intervalInversion`, `sightReading`, the
harmony generators (`chord`, `chordAnalysis`, `roman`, `scaleDegree`, `cadence`) and the rhythm ones (`meter`, `noteValue` (names, matching rests, how many fit, beats, ties, tuplets),
`rhythmErrors`, `rhythmHearing`, and in M5b `rhythmTap` and `rhythmWrite`; in M6b `melodicDictation`). Each
implements the `Generator` interface ([`framework/types.ts`](../../src/exercises/framework/types.ts)):
- `parse(params)`: validates the drill's params with a zod schema and fills defaults.
- `generate(rng, params, mode)` → a `Question`: `prompt` (text, optional staff, optional sounds), `input` (what to
  collect: `choice`, `staff`, `notes`, `steps` (a played sequence), `keySignature` (placed accidentals), and from
  M5b `taps` (tapped times) or `rhythm` (a written rhythm)) and
  `data` (the generator's own record, used by `check`).
- `solve(question)` → the right answer. Tests use it to answer every drill.

Shared helpers are in [`shared.ts`](../../src/exercises/generators/shared.ts): `positionName` / `whereOnStaff`
name a line or space the way the book counts them ("the 2nd space (treble clef spaces, bottom to top: F A C E)"),
and `spellLike` spells a played note like the expected one, so a wrong note next to G♯ reads G or A, not A𝄫.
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
component for the question's kind: `ChoiceAnswer` (buttons; number keys, or an option's own key: a letter, or a number of one or two digits),
`StaffAnswer` (StaffEntry + Check/Enter), `PlayAnswer` (collects notes from MidiService `chord` events until it
has enough), `StepsAnswer` (a played sequence, one step per key press or per chord) or `KeySignatureAnswer`
(KeySignatureEntry + Check/Enter).

**Functional ear training** (M3). A prompt can carry a `context`: the I–IV–V–I cadence of a random key
(`keyCadence` in [`harmony.ts`](../../src/exercises/generators/harmony.ts)). `useDrillSession` plays it quickly,
rests, then plays the question (`promptSound`); `PromptView` adds "Without the cadence". `roman` (hear) and
`scaleDegree` (hear, play) use it, a new key every question, so the answer comes from what the chord or note
*does*, not from remembering pitches. Feedback carries the same context, so "Hear the answer" replays it in key.

**Rhythm questions** (M5). [`rhythmShared.ts`](../../src/exercises/generators/rhythmShared.ts) builds random
bars from one-beat *cells* (`q`, `8 8`, `8. 16`, `3[8 8 8]` in simple meters; `q.`, `8 8 8`, `q 8`, `2[8 8]` in
compound ones), written for a quarter or dotted-quarter beat and scaled to the time signature (`8 8` is `q q` in
2/2). Level 1 has quarters and eighths, 2 adds sixteenths, dots and rests, 3 tuplets and syncopation. A bar is kept
only if the engine says it is written correctly. Rhythms are notated on a one-line staff and sound as `timed`
notes: a count-in bar of clicks, then the rhythm on C5. For meter by ear there are no clicks; a low C sounds on
each downbeat, so the beat and its division have to be heard from the rhythm. The notation-error drill makes a
bar wrong on purpose (a dot added, a note dropped, a beam no convention would write, such as across the middle of 4/4 or 6/8 in twos, an off-beat note across the middle of the
bar) and asks the engine's `notationIssues` what is wrong, so the answer and the checker can't disagree.

**Tapping and writing rhythms** (M5b).
- [`rhythmTap.ts`](../../src/exercises/generators/rhythmTap.ts): *play* mode shows a rhythm to tap (rhythm
  sight-reading); *hear* mode plays it, then you tap it back. The question's `taps` input carries the clicks (a
  count-in bar, and the beats unless the tier turns them off), where the rhythm starts and how long to listen.
  [`TapAnswer`](../../src/ui/components/Drill/TapAnswer.tsx) answers with the tap times in seconds from the
  rhythm's first beat, minus the calibrated latency, and `check` grades them with the engine's `gradeTaps`: a tap
  counts within an eighth of a beat (at least 35 ms) of its note, and every note needs one, with no extra taps.
  Taps go to notes in order (the matching with the most hits, then the least error), because windows can
  overlap: compound-meter sixteenths are a sixth of a beat apart, so a steady tapper late by most of a window
  would otherwise be given the next note.
  The feedback names the first few problems ("Beat 2: 300 ms late", "After beat 3: no tap"), the average lean, and
  carries `taps` for the timeline in the feedback panel. The confusion is `tapping: in time → late | early | missed
  | extra`.
- [`rhythmWrite.ts`](../../src/exercises/generators/rhythmWrite.ts), answered on StaffEntry's rhythm-only staff
  ([notation guide](notation.md#writing-rhythm-m5b)):
  - *write*, task `complete`: the start of a well-written bar, cut on a beat with 1–3 beats left. Any ending is
    right if the given notes stay, the bar adds up and the engine finds no notation issue.
  - *write*, task `rewrite`: a bar with a note hiding a beat (the notation-error drill's `hiddenBeatBar`), or two
    bars with a note across the bar line. Right if it sounds exactly the same (`soundingNotes`: starts and lengths)
    and has no issues.
  - *hear* (dictation): right if every note starts in the right place and it's written correctly. A different
    length (a quarter written as an eighth and an eighth rest) is mentioned but not wrong, because piano notes
    fade (DECISIONS "M5b decisions"). The confusion is the first beat heard wrong, as rhythm text
    (`rhythmDictation: 8. 16 → 8 16 16`).
  Problems are explained one sentence each and the columns marked; written rhythms are always auto-beamed, so beam
  issues can't come up.
- [`melodicDictation.ts`](../../src/exercises/generators/melodicDictation.ts) (M6b): a cadence sets the key and a
  short melody plays. Melodies are generated by rules: they start on 1̂, 3̂ or 5̂, move mostly by step, follow a leap
  (a 3rd to a 5th) with a step back, never leap a tritone or step an augmented 2nd (6̂ to a raised 7̂ in minor), and
  end by step on 1̂ (a quarter of the time on 3̂ or 5̂). The walk keeps the ending reachable as it goes, so long
  melodies don't need many retries. Range: 5̂ below to 6̂ above the tonic, which sits between F4 and E5.
  - *hear*, pitch-only tiers: the plain staff answer (`staff`, one note per column, the first note given),
    checked note by note; a same-sounding wrong spelling is named as such.
  - *hear*, tiers with `rhythm`: the timed sound plays the cadence, a count-in bar and the melody; the answer is
    `melody` (StaffEntry's pitched rhythm mode, the first note and its value given). Each expected note is
    matched to the written note that starts at the same moment; a missing or extra onset and a wrong pitch are
    marked, and the engine's `notationIssues` apply as in rhythmic dictation.
  - *play*: play the melody back on a keyboard (`steps`), any octave as long as the whole melody moves together;
    the rhythm isn't checked.
  The confusion is the first wrong note as degrees (`melodicDictation: 3̂ → 4̂`); spelling and octave slips log none.
- These set `placement: false` on the generator: the placement test skips them (it checks knowledge, before tap
  timing is calibrated).

**Four-part writing** (M7a, book ch. 26–27):
[`voiceLeading.ts`](../../src/exercises/generators/voiceLeading.ts) takes Roman-numeral progressions and uses the
engine's checker (`engine/voiceLeading.ts`) as the judge, with chapter 26's rules (`rules: "triads"`) or all.
- *write* and *play*: the `satb` answer (SatbEntry, the numerals under the columns; `givenBass` writes the bass
  in first). Right when each chord is complete, over the numeral's bass, spelled as the chord spells it (played
  notes are respelled), and the checker finds no errors; warnings are mentioned. The feedback marks the notes of
  each error and shows the app's voicing (`voiceAnalysed`) as one good answer.
- *read* (find the error): one upper voice of the app's voicing moved to another chord tone, kept only if it
  breaks exactly one rule from `errors`; name the rule. The feedback quotes the checker and the fix. The wrong
  choices: always the answer's look-alike (`PARTNER`: parallel 5ths and octaves, doubled leading tone and 7th,
  unresolved leading tone and 7th), then the drill's other errors, then others its rules cover, with any that a
  warning in the passage makes look half right (`RESEMBLES`) offered last (M7c).
- *hear*: the progression twice, a rest between, once with parallel 5ths or octaves planted the same way.
Confusions: `voiceLeadingError` (rule names, narrowed by `focus`), `partWriting` (written answers), and
`parallelsByEar` (first or second time, not narrowed). Chapter 29 (M7b) uses the same generator with chromatic
progressions (`voice-leading.chromatic`); `chromaticTendency` can be planted.

**Species counterpoint** (M7c, book ch. 30): [`counterpoint.ts`](../../src/exercises/generators/counterpoint.ts),
over the cantus firmi in [`exercises/cantusFirmi.ts`](../../src/exercises/cantusFirmi.ts) (data in
`content/cantusFirmi.ts`). Params: `species`, `cantusFirmi` (ids), `position` (above, below, either; fourth species
is always above), `maxKeyAccidentals` (move the c.f. to another final, its mode kept) and `errors`.
- *write*: the `counterpoint` answer (CounterpointEntry against the c.f.). Right when every note is written and
  the checker finds no errors; warnings are mentioned. The feedback marks the notes of each error and shows a model
  solution.
- *read*: a model solution with one note changed so that it breaks exactly one rule from `errors` (`plantOne`
  tries only changes that could break it, so a question checks a few dozen lines, not every note against every
  slot); name the rule. Choices: the answer's look-alike (`PARTNER`) when the drill has it, then its other errors.
Model solutions are found by the engine's solver and kept, four per exercise, each from its own fixed seed
(`solutionFor`), so a seed always gives the same question. Confusions `counterpoint` (written) and `cpError`
(narrowed by `focus`). Sound goes in `timed`; the score in `Notation.lines`.

**Fugal answers** (M7d, book ch. 30.8): [`fugue.ts`](../../src/exercises/generators/fugue.ts), over the
original subjects in [`exercises/fugueThemes.ts`](../../src/exercises/fugueThemes.ts) (data in
`content/fugueThemes.ts`). Params: `subjects` (ids; all by default); `maxKeyAccidentals` (0–4, default 0): move
the subject to a random key of its mode with up to that many sharps or flats (`subjectIn`, `signaturesFor`: by
exact interval, the tonic in the nearest octave, skipping keys where the subject or answer needs a double
accidental). The question keeps the move as `data.signature`.
- *read*: the subject and its answer on two staves (`Notation.lines`); real or tonal? *hear*: the same, played.
  The feedback says why (`explain`: the head and its 5̂, or no 5̂ in it) and marks the changed notes.
- *write*: the `melody` answer (the melodic-dictation entry, nothing given): the answer's notes in the subject's
  rhythm, at any octave (the octave of the first note that lines up). A wrong note is explained by the rule: a
  head 5̂ answered a 5th up, a 5̂ after the head answered by 1̂, or simply not the subject's note a 5th up.
Confusion `fugueAnswer` (Real answer vs Tonal answer); no `focus`, since a drill needs both kinds. The answers are
pinned for every subject in `fugueThemes.test.ts`; a seeded test in `fugue.test.ts` checks moved subjects are
answered by the same rule.

**Non-chord tones in a melody** (M8a, book ch. 10): [`nct.ts`](../../src/exercises/generators/nct.ts). Melodies
are generated: a skeleton of quarter-note chord tones over a short progression (major, minor, or one over a
held tonic for pedal points), with one figure placed in it by a template for the kind (a suspension is prepared,
tied over the barline and resolved down). A candidate is kept only if `readMelody` reads the target as the kind
asked for and every other note as a chord tone, and the melody is singable (C4–A5, no augmented or diminished
leaps, nothing over an octave), with no fault against the bass (`outerVoiceFaults`), and with suspensions only
4–3, 7–6 or 9–8; up to 400 tries. The bass is `harmonyBass` given the melody (a pedal's held tonic drops an octave the same way), so every
chord has room for at least two accompaniment notes; a bass below C2 or leaping past an octave is thrown away
(`bassFits`). A seeded test checks 1,020 questions for faults, for the
accompaniment staying between bass and melody, and for those two notes. Params: `kinds`, `keyModes`, `maxKeyAccidentals` (default 3),
`chordTones` (read mode may mark a chord tone instead, a quarter of the time).
- *read*: the melody and bass on two staves, numerals under the bass, one note marked; name it (or "Chord tone").
- *hear*: the melody over the chords, played; name its one NCT. Only passing, neighbour, appoggiatura,
  anticipation, pedal and suspension (`HEARABLE`): the others differ from these only on paper.
- *write*: the melody with a gap; write the asked-for NCT there (a `staff` answer, one note). Graded by
  `readMelody` on the melody with the note in, so any note of the right shape is right (`WRITABLE` leaves out
  double neighbours, two notes, and pedal points, which are in the bass).
A tier whose `kinds` don't fit the mode uses the mode's own list. The feedback labels every NCT (OMT's
abbreviations, PT NT APP…) and explains the target. Confusion `nct`.

**Melodic alteration** (M8a, book ch. 11.2): [`motive.ts`](../../src/exercises/generators/motive.ts), over the
original motives in [`exercises/motives.ts`](../../src/exercises/motives.ts) (data in `content/motives.ts`).
Params: `alterations` (at least two), `motives`, `maxKeyAccidentals` (default 0; moves the motive with
`moveToKey`). A variant must have exactly one reading (`exactReadings`), so a transposition that is also a
tonal inversion is never asked.
- *read*: the motive and a later version on two staves, one clef for both; name the alteration. *hear*: played.
- *write*: an exact alteration (transposition, inversion, retrograde, augmentation, diminution), from a given
  first note (a `melody` answer, any octave); trailing rests are ignored, and the feedback says which note or
  value is off.
Confusion `motive`.

**Non-chord tones** (M7b, book ch. 28): [`embellish.ts`](../../src/exercises/generators/embellish.ts).
- *write*: every note of the app's voicing is given and locked (`notesLocked`, `offerNcts` on the `satb` answer
  spec); add `count` NCTs, including the `kinds` asked for, from the menu. Graded by the checker with the NCTs
  (`answer.ncts`). The model answer is built the same way: NCTs added one at a time, each kept only if the passage
  still has no errors.
- *read*: that model answer with one more NCT (a step or a 3rd above or below a chord tone, not a chord tone
  itself, on or after the beat) that breaks exactly one of parallel 5ths, parallel octaves, a clash or "not a
  non-chord tone"; name it. Only the chords around a candidate are checked (the rest had no errors). Never an
  on-beat NCT on the first chord or an after-beat one on the last (nothing on one side: it would always be "not a
  non-chord tone"), and the first and last chords only when nothing in between breaks the rule.
Sound with NCTs goes in `timed` (the eighths); confusions `nctPlacement` and `nctError` (narrowed).

**Harmonic dictation** (M10): [`harmonicDictation.ts`](../../src/exercises/generators/harmonicDictation.ts). `NEXT` says
what each chord usually goes to; `dictationProgressions` lists every walk through it from I to a cadence (`cadenceOf`),
limited to a level's `chords` and holding at least one of its `features`. Chords are written as in major, and a minor key
uses its own. [`BassNumeralsAnswer`](../../src/ui/components/Drill/BassNumeralsAnswer.tsx) collects both halves: number
keys pick numerals, also while the staff has the focus, and a numeral moves on to the next chord without one. `check`
explains each wrong chord; the voicing's `smoothBass` keeps 7ths out of the bass line; two chords over the same bass (IV and ii⁶) are told apart by the notes above it. To allow
another chord, add it to `DICTATION_CHORDS`, `MINOR` and `NEXT`: the tests check each step against the flowchart.

**Harmony drills** (M6a, book ch. 9 and 16–18). They lean on the engine's `progression.ts`, `figuredBass.ts`
and secondary chords in `roman.ts`:
- [`harmonicFunction.ts`](../../src/exercises/generators/harmonicFunction.ts): a chord (on the staff, or by ear
  after the key cadence) → tonic, tonic prolongation, pre-dominant or dominant. The subtonic VII of minor and a
  lone I⁶₄ are never asked, since their function depends on context.
- [`progression.ts`](../../src/exercises/generators/progression.ts): progressions are lists of numerals in the
  drill JSON (`"I vi ii6 V7 I"`; starting on `i` means minor), checked by `parse` so a typo fails at load.
  *Read* blanks one inner chord and offers it with three of the key's triads that break the flowchart on one side;
  any option that fits both sides is right, so the check doesn't depend on the drill author picking a unique
  answer. *Hear* plays the progression after the cadence and offers four from the same list and mode.
- [`figuredBass.ts`](../../src/exercises/generators/figuredBass.ts): *read* asks a chord's inversion figures;
  *write* gives the bass on a grand staff and the full figures (`figuresFor`, with accidentals: `7/♯` for V7 in
  minor) and checks the realization with `checkChord`, plus "the bass stays the lowest note".
- [`sixFour.ts`](../../src/exercises/generators/sixFour.ts): fixed patterns for the four kinds of six-four; the
  wrong-answer message says what the bass does.
- [`secondary.ts`](../../src/exercises/generators/secondary.ts): ids are `type|target|inversion`. A secondary
  chord that's also diatonic (V7/III in minor is VII7) is never asked, since only its resolution would tell.
  *Hear* plays the chord and its target after the cadence and offers every target the type can have. `focus`
  narrows a mix-up of targets to those two targets (one type), or of types to those two types (one target).
- [`chromatic.ts`](../../src/exercises/generators/chromatic.ts) (M6b): borrowed chords, the Neapolitan, augmented
  sixths and, mixed with secondary chords, §21.6's "which chromatic chord?". A drill lists `chords` as numerals
  ("♭VI", "N6", "Ger+6", "V7/V") and `compare`, numerals offered as answers next to them (the diatonic IV next to
  iv). A question picks a numeral and a key where it reads back as that chromatic chord, so iv is asked only in
  major and EnGer+6 only in major. *Hear* plays the chord in a short progression chosen by what it does (a
  pre-dominant between I and V, an augmented sixth before I⁶₄, the Picardy I at the end of a minor progression),
  and the asked chord is any choice that fits the same progression, the compared diatonic ones included; EnGer+6
  is never asked by ear, since it sounds exactly like Ger+6. Ids are the numerals. `focus` asks about the two
  chords mixed up, each offered against the other.
- [`modulation.ts`](../../src/exercises/generators/modulation.ts) (M6c): `task: "related"` asks for a closely
  related key (read: one among keys two or three accidentals away and the parallel key; write: the signature of
  "the dominant of D major", checked by `judgeSignature` from `keySignature.ts`). `task: "modulation"` voices a
  short modulation through a pivot (engine `pivotChords` and `pivotModulation`) on the grand staff in the old
  key's signature. *Read* asks the new key (the wrong keys are ones the same pivot chord also belongs to, so the
  chords after it decide) or the pivot as two numerals (the other pivots between the keys are the wrong answers).
  *Hear* plays a cadence in the old key, then the modulation, and asks where it went ("the dominant (V)").
  `degrees` names the new keys by their tonic's degree (1 = the parallel key); with none, an enharmonic drill
  goes to any key with a pivot of the `pivotKinds` and chord `qualities` asked. `pivotChords` is cached, so a
  question takes a few milliseconds after the first. Mistakes are logged under the topic `modulation`.

**Chord answers** (M3). `checkChord` in `harmony.ts` serves the chord and Roman numeral generators: written chords
are checked for spelling first, then wrong or missing notes, then the bass note (the inversion); played chords by
sound and bass only. Doubled notes and octaves don't matter.

**Timed drills.** A tier can set `targetMs`. A right answer slower than that is recorded as `slow`: it still
shows as correct ("slower than the 2.5 s target, so it counts half"), but counts 0.5 towards the accuracy the SRS
grade uses. The summary shows the typical time against the target. The note-naming drills use this.

**Spaced repetition** ([`src/srs/`](../../src/srs/)). One SRS item = drill × tier × mode (`intervals.perfect/0/hear`).
When a session ends, [`items.ts`](../../src/srs/items.ts) turns its accuracy into a rating (< 60% Again,
< 80% Hard, < 95% Good, else Easy), asks the scheduler for the next due date, and opens the next tier if the
session went well (≥ 85%). [`progressStore.recordSession`](../../src/state/progressStore.ts) saves the item, the
session, every attempt and every mistake in one IndexedDB transaction.
[`practice.ts`](../../src/srs/practice.ts) builds **Review due** (every due item, most overdue first) and
**Practice today** (blocks of 8 questions: about 50% due reviews, 30% weak spots, 20% new material in course order,
rotating modes; a share that can't be filled passes its blocks to reviews, then weak spots, then new). New material is drawn first from a two-chapter window (the earliest chapter with anything new, and the
next), so a mode with nothing early in the course doesn't pull in a drill from much later.

**Weak spots and targeted drills** (M3b). Every wrong answer's confusion is saved (`mistakes` table). The
[`weakSpots.ts`](../../src/srs/weakSpots.ts) module groups them by topic and confused pair, both ways round
(`m6 → M6` and `M6 → m6` are one weak spot, keyed `["interval","M6","m6"]`), and weighs each mistake by age: 1 when
fresh, halving every 14 days. Below 0.25 a weak spot isn't listed. A targeted session at 90% or better clears it:
mistakes before it stop counting. The progress store keeps the last eight weeks of mistakes in memory, so the
[Weak Spots page](../../src/pages/WeakSpotsPage.tsx), Home and Practice today rank them without reading the database.

A **targeted drill** is the weak spot's latest drill, tier and mode, narrowed by the generator's optional
`focus(params, confusion)`: `interval` sets `intervals` to the pair, `cadence` and `scale` their `types`, `chord`
its `qualities` (from quality names, symbols, or what was written or played), `roman` and `scaleDegree` their
`degrees` and key mode (one degree when it was the right chord in the wrong inversion), `meter` its time
signatures, `rhythmErrors` its errors (leaving out "Written correctly" when two errors were confused), `noteValue` the two names or rests mixed up (`only`; still four choices), `intervalSize` its `sizes`, `intervalInversion` the intervals whose inversions were mixed up. `focus` reads the labels the
generator logged, so it also works for mistakes saved before it existed; when it can't narrow (key signatures,
note names, a played note), the targeted drill is the same tier as it is. `focusDrill` (in
[`drill.ts`](../../src/exercises/framework/drill.ts)) also drops the harder tiers so the session can't stretch.
Targeted sessions are practice-only: `recordFocusSession` saves the session (item id `weak:<key>`), attempts and
mistakes, but no SRS item. They run from the Weak Spots page (`/drills/:id?mode=&tier=&focus=<key>`) or as Practice
today's weak-spot blocks.

**Jazz chords and voicings** (M9a).
- [`jazzChord.ts`](../../src/exercises/generators/jazzChord.ts) (`jazzChord`) draws a root and one of `types`
  (suffixes as in `JAZZ_SUFFIXES`). Read offers symbols on the same root; hear asks for the type; write takes
  either spelling of an altered note; play takes any voicing with the root lowest. A wrong answer names the members
  that differ, and, if what was written or played is another chord, says which. Confusions: `jazzChord`, with
  targeted sessions (`focus`).
- [`jazzVoicing.ts`](../../src/exercises/generators/jazzVoicing.ts) (`jazzVoicing`): read and hear show one
  five-note voicing of one of `types`; write and play give a progression from `JAZZ_PROGRESSIONS` with its roots and
  the first chord's guide tones, and grade the other 3rds and 7ths chord by chord. Confusions: `jazzVoicing`.

**Jazz progressions, scales and sonorities** (M9b).
- [`jazzProgression.ts`](../../src/exercises/generators/jazzProgression.ts): `progressions` are ids in
  [`jazzProgressions.ts`](../../src/exercises/jazzProgressions.ts). With `substitutes`, half the read questions ask for a
  tritone substitute (confusions `tritoneSubstitute`, which can't be narrowed).
- [`chordScale.ts`](../../src/exercises/generators/chordScale.ts): with `types` alone, name or write a scale. With
  `chords`, match one: wrong choices never fit the chord, and a written scale is compared with the fitting one
  nearest to it. Played ones end on the top root (`until`), since fitting scales differ in length.
- [`sonority.ts`](../../src/exercises/generators/sonority.ts): `ask` is `technique`, `stack` or `polychord`. Random planing
  examples are drawn again until they show only their own technique (`fair`).

**Set theory** (M9c). Answers are often a row of numbers: the `numbers` input, drawn by
[`NumbersAnswer`](../../src/ui/components/Drill/NumbersAnswer.tsx). `format` says how the row is written (`[11, 2, 3]`,
`(014)`, `101100`); give `length` only when the question already says how many there are.
- [`pcSetForm.ts`](../../src/exercises/generators/pcSetForm.ts): `ask` is `integers`, `normal` or `prime`. It logs a
  confusion only for a slip it recognizes (a wider order, the other inversion), not for every pair of rows.
- [`setClass.ts`](../../src/exercises/generators/setClass.ts): `vector`, `class` or `z`. A Z question's options show prime
  forms only, since a Forte number's Z would give it away.
- [`setOperation.ts`](../../src/exercises/generators/setOperation.ts): `T`, `TI` or `find`. `find` uses only sets with no
  symmetry, so one operation is right; in play mode it's left out.

**Serialism and minimalism** (M9d).
- [`rowForm.ts`](../../src/exercises/generators/rowForm.ts): `ask` is `kind` or `form` (with its number), `length` the
  notes in the series. By ear it always asks for the kind, with both lines shaped by `rowMelody`
  ([`rows.ts`](../../src/exercises/rows.ts)).
- [`rowWrite.ts`](../../src/exercises/generators/rowWrite.ts): `kinds` are the forms it may ask for; list one twice to
  make it likelier. Order counts and octaves don't.
- [`process.ts`](../../src/exercises/generators/process.ts): `ask` is `process` or `shift`, `size` the notes in the
  pattern, `repeats` whether notes come back. Shift patterns look different from every starting point
  (`rotationsDiffer`), so one answer is right.

**Binary, ternary, sonata and rondo forms** (M8d).
- [`forms.ts`](../../src/exercises/forms.ts) builds a piece from text (`buildForm(text, key)`): sections split by
  `|`, each `Theme[=Name]` then `::` (repeated) or `:`, then phrases `opening[@K]/ending[@K]` from
  `content/phrases.ts`; an ending takes its opening's key unless given (a modulating phrase). Themes are A, B, C and
  Dev, and T, K, R (transition, closing, retransition), which `largeGroups` counts with the section before. Each
  half is in its own key (`keyAt`: I, IV, V major; ii, iii, vi minor; minor keys lower 3̂, 7̂ unless over V, and 6̂
  unless it steps to a raised 7̂), and `halfShifts` moves halves by octaves so a key change never leaps more than
  an octave. `formProblems` checks part-writing (each half in its key), the cadences, ranges and leaps.
  `formSound` plays repeats; `playedPiece` writes them out (each section as played, none repeated), for a quiz
  and for `formProblems`' leap check where a repeat goes back to its start; `formLines` writes the score (repeat signs, sections, phrase letters or numbers,
  cadences, numerals with a key named where it changes, "G: IV"); `formTimeline({ reveal, large, numbered })` numbers
  the phrases as played (`numbered: 'phrases'`, the default) or the sections ("1", "1 again"), or names them, with phrases (and their cadences) and keys (short: "C", "a"); `formPlan` is a large form's
  themes over its keys. Names a section has (`A=Refrain`) appear only once revealed.
- [`smallForm.ts`](../../src/exercises/generators/smallForm.ts) (`smallForm`) asks one property of a random piece:
  `type` (the `forms` param), `continuity` or `principle` (binary pieces only, half the answers each way).
  `randomSmallForm(rng, form, end)` writes two reprises of two phrases (or A B A with one of A or B repeated:
  eight phrases as played, like the binaries), the first half ending in the tonic, the dominant or on a half
  cadence; `generate` keeps one the engine classifies as asked with no problems. A `type` prompt is the piece
  written out as played, phrases numbered (score or timeline), so its shape is the same for every form;
  `continuity` and `principle` number sections.
  Confusions: `smallForm`, `formContinuity`, `binaryPrinciple`.
- [`largeForm.ts`](../../src/exercises/generators/largeForm.ts) (`largeForm`) names a random miniature's form
  (read: `formPlan`; hear: large sections numbered) or, `key`, the key of a theme or episode away from the tonic
  (heard after the first section; read: that section's score, no numerals); the `keys` param narrows the choices.
  Confusions: `largeForm`, `largeFormKey`. A quarter lasts 0.36 s (`LARGE_QUARTER_SECONDS`).

**Accompaniments and contrast** (M8c).
- [`textures.ts`](../../src/exercises/textures.ts) realizes a pattern over a progression
  (`textureExample(id, progression, key, { bpm, muted })`): `chordSpans` turns "I V vi IV" into chords in the key,
  `realize` gives each part its notes (a chord struck within an eighth before a change belongs to the next chord;
  a note held over a change is cut and the new chord struck), `partsSound` the timed notes (drums with
  `voice: 'drums'`), `partsLines` a staff per pitched part, `patternGrid` the grid, `chordTimeline` the chords.
- [`texture.ts`](../../src/exercises/generators/texture.ts) (`texture`) asks which pattern it is: read shows the
  staff (two bars a line), the grid and the chords' timeline; hear plays it over four numbered bars
  (`barTimeline`), the same for every pattern, since the chorale's two chords a bar would give it away. The
  feedback shows the chords. The `patterns` param lists
  the choices (the tiers go from piano textures to grooves); the confusion topic is `texture`. The prompt is built
  with `neutral` part names (`partName`): "Chords", "Bass", "Broken chord", and "Percussion" for a drum only one
  pattern uses, so no label gives the answer away; the feedback uses the lessons' names ("Alberti bass",
  "Clave"). A test checks every read prompt's labels.
- [`contrast.ts`](../../src/exercises/contrast.ts) plays four bars of an M8b tune with `SectionSettings`, a value
  for each element (harmony, rhythm, timbre, texture, articulation, dynamics, register). `contrastPlayback` plays
  sections one after another with a beat's gap and a timeline; `reveal: false` names them "Section 1", "Section
  2". [`generators/contrast.ts`](../../src/exercises/generators/contrast.ts) (`contrast`, hear only) changes one
  element from random settings (`flip`) and asks which; the feedback says what changed and what stayed the same
  (`describe(settings, key, elements)`, the other elements joined by semicolons: some values have commas).
  `elements` lists the choices; the confusion topic is `contrast`.

**Phrases and pop forms** (M8b). Both drills build a piece, then ask about it; `generate` keeps drawing until
the engine's own answer is one of the drill's choices and the piece has no fault.
- [`phrases.ts`](../../src/exercises/phrases.ts) builds a piece of four-bar phrases in a major key from
  `content/phrases.ts`: a two-bar opening and a two-bar cadential ending each, in C major, moved with `moveToKey`
  (`buildPiece("step-down/hc-plain step-down/pac-passing", key)`). `elide` drops the last bar of each phrase but
  the last, so its cadence is the next phrase's first bar. `pieceProblems` checks every phrase for outer-voice
  faults (within the phrase: a cadence followed by a new opening isn't voice leading), that its cadence is the one
  it claims, and the ranges. `pieceLines` draws melody and bass with numerals, phrase labels and cadences;
  `pieceTimeline` the rows the playback follows (phrases, cadences, letters).
- [`phrase.ts`](../../src/exercises/generators/phrase.ts) (`phraseForm`) names the form (read: written out
  four bars a line, `Notation.barsPerSystem`, with phrase numbers and numerals; hear: played) or the cadence that
  ends a phrase (no numerals). Confusions are `phraseForm` and `phraseCadence`; `focus` asks only the confused two.
  A double period is only asked when its first pair isn't a period already (`weakFirstPair`). `pieceProblems`
  also rejects an augmented leap in the bass.
- [`popSketch.ts`](../../src/exercises/popSketch.ts) builds a short sketch of a form from `content/popSections.ts`
  in any key: chords, a bass and a melody for each section, at 120 bpm, a comping pattern per section. `SKETCHES`
  lists the sketches of each form; `sketchSound(sketch, only)` plays some sections; `sketchTimeline` gives the
  sections, chords and letters. Prompts pass `openClosed: false`: a section's span never says open or closed
  before the answer (the feedback's does).
- [`popForm.ts`](../../src/exercises/generators/popForm.ts) (`popForm`) asks for the form, simple or contrasting
  verse–chorus, or whether a section is open or closed. Read mode shows a chord chart (no staff); simple
  verse–chorus is only asked by ear: with the sections numbered, it looks like one section four times.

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
  answers 25 generated questions per tier and mode correctly (with `solve`), so a bad file fails CI. Never rename a shipped drill
  `id`: progress is stored against it.
- **New question type:** write a generator in `generators/` (params schema, generate, check with specific
  feedback, solve), register it in [`registry.ts`](../../src/exercises/registry.ts), add tests like `interval.test.ts`.
  If it needs a new answer kind, add it to `AnswerSpec`/`Answer` and an input component in `DrillRunner`.
- **Grading and unlocking** live in `srs/items.ts` (tested in `items.test.ts`); Practice today's mix in
  `srs/practice.ts` (`practice.test.ts`); weak-spot ranking in `srs/weakSpots.ts` (`weakSpots.test.ts`).
- **Targeted drills:** give a new generator a `focus` if its confusions name things its params can select.
  [`focus.test.ts`](../../src/exercises/focus.test.ts) answers every built-in drill wrongly, narrows on the logged
  confusion and checks the narrowed drill asks about at most those two things. Changing a confusion's labels
  changes weak-spot keys: old mistakes then count as a separate weak spot until they fade.
- Pitfall: a generator must produce at least one question for every combination of params it allows, or it throws
  "No notes fit". `drills.test.ts` catches this for the built-in drills.

## 6. Try it yourself
- Add a drill "Thirds only, bass clef" (`intervals.thirds-bass`) with one tier. Run `npm test`, then find it on
  the Drills page.
- Make the bass clef notes drill stricter: give its second tier `"targetMs": 1500`, run a session slowly, and
  watch the summary's "Right but slow" line and the grade change.
- Give `keySignature` a `focus`: for a confusion between two keys, narrow `keyModes` and set `maxSharps`/`maxFlats`
  so only keys up to the larger signature come up. Add a case to `focus.test.ts`.
- Make hear mode also accept a played answer: in `interval.ts`, return `{ kind: 'notes', count: 2 }` for hear mode
  and extend `checkNotes` so it compares the played interval's size rather than the exact notes.
