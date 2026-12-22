# Notation: Staff and StaffEntry

## 1. What it does
Draws music on a staff and lets you write on one. `Staff` displays notes (treble, bass, alto, tenor or grand staff,
with a key signature). `StaffEntry` is the input: click lines and spaces, type note names, or play notes, and edit
accidentals and spelling. Every "write" drill from M2 on will use StaffEntry. See
[ARCHITECTURE §3 UI](../ARCHITECTURE.md#ui-srcui-srcpages). Code: [`src/ui/components/Staff/`](../../src/ui/components/Staff/),
[`src/ui/components/StaffEntry/`](../../src/ui/components/StaffEntry/), rules in [`src/engine/notation.ts`](../../src/engine/notation.ts).

## 2. How it works

### The key idea: the engine decides, VexFlow draws
Which accidentals to print, which staff of a grand staff a note goes on, and which note a click means are
notation *rules*, so they're in the engine ([`notation.ts`](../../src/engine/notation.ts), see [engine.md](engine.md)).
[`renderStaff.ts`](../../src/ui/components/Staff/renderStaff.ts) only turns the answers into VexFlow objects.

### Drawing (Staff)
1. [`Staff.tsx`](../../src/ui/components/Staff/Staff.tsx) measures its width (`ResizeObserver`) and calls
   `loadStaffRenderer()`, which does `import('./renderStaff')` once. Vite puts that module and VexFlow in a separate
   chunk, downloaded the first time a staff is shown. The loader then waits for the Bravura and Academico fonts
   (`document.fonts.load`, at most 3 s): VexFlow starts loading them on import but doesn't wait, and a staff
   drawn before Bravura is ready is measured with the wrong glyph widths (key-signature accidentals overlap the
   clef). StaffEntry and KeySignatureEntry draw through `Staff`, so they wait too.
2. `renderStaff(container, model, colours)` builds the picture with VexFlow's low-level API:
   - a `Renderer` with the SVG backend, one `Stave` per clef (two for a grand staff, joined by a brace
     `StaveConnector`), `addClef`, and `addKeySignature('flats_2')` (we pass the count, so spelling never depends on
     VexFlow's key names);
   - one `StaveNote` per column, a whole note (`duration: 'w'`) holding all its pitches (`keys: ['e/4', 'g/4']`; the
     letter decides the line). An empty column is a `GhostNote`, which takes space but draws nothing;
   - an `Accidental` modifier wherever `displayedAccidentals` says so (it's given the column before, so a note
     that returns to the key signature after an altered note on its line or space shows ♮, M6c); per-note colours with `setKeyStyle`;
   - a `Voice` per staff, and one `Formatter` for all voices, so a chord's treble and bass parts line up.
3. It returns a **layout**: each staff's middle-line y and line spacing, and each column's x. StaffEntry needs this
   to turn a click into a note.

VexFlow terms: a **Stave** is one five-line staff; a **StaveNote** is a note or chord on it; a **Voice** is a
sequence of notes that must add up to a time signature (we use 4/4 per whole note); the **Formatter** spaces notes
horizontally; **modifiers** (accidentals, dots, articulations) attach to a note's individual keys by index.

The drawing is hidden from screen readers. The `<figure role="img">` around it has a description from
[`describeStaff`](../../src/ui/components/Staff/describeStaff.ts), e.g. "Treble staff, B♭ major: E♭4 G4 (selected)".
Note ink is `currentColor`, so light/dark themes work without redrawing.

### Drawing rhythm (M5)
When any column has a `duration`, [`renderStaff.ts`](../../src/ui/components/Staff/renderStaff.ts) draws rhythm
instead of whole notes. The engine ([`rhythm.ts`](../../src/engine/rhythm.ts)) still decides everything:
- each column becomes a `StaveNote` with its value and `dots` (and a `Dot` modifier per dot: VexFlow counts dots
  in the ticks, but draws them only as modifiers); rests sit on the middle line of the clef;
- `bars()` says where bar lines go: a `BarNote` is put between the bars in the voice;
- `beamGroups()` (by the beat) or `rhythm.beams` (to show a beaming mistake on purpose) → `Beam`s, and
  `tupletGroups()` → `Tuplet`s (bracketed unless beamed). Both are made *before* formatting, because they change
  stems, flags and spacing; ties (`StaveTie`) are drawn after;
- the voice is in `Voice.Mode.SOFT`, so a bar that's too long or short (a notation-error question) still draws;
- `rhythm.hideTimeSignature` bars and beams by the time signature without drawing it ("which time signature?");
- `rhythm.rhythmOnly` draws a one-line percussion staff: a percussion clef, only the middle line visible, every
  note on it with its stem up.
`columnX` still has one x per column (bar lines are left out), so StaffEntry hit-testing is unchanged.

### Performance markings
`rhythm.markings` is a line of text such as `"tempo=Allegro 0:p 0-3:cresc 3:fermata 3:repeat-end"`: `N:sign` is on column N
(from 0), `A-B:sign` spans columns. [`markings.ts`](../../src/engine/markings.ts) parses it, describes it for screen readers, and
`performMarkings` turns it into sound, repeats included. [`renderMarkings.ts`](../../src/ui/components/Staff/renderMarkings.ts) draws
it: articulations as VexFlow modifiers before formatting; dynamics, hairpins, slurs, octave lines and endings after, once the
notes have their places. Lessons use it through `<MarkedExample>`. It doesn't work on a grand staff.

To add a sign: add its name to a list in `markings.ts`, say how it sounds in `performMarkings`, then draw it.

`rhythm.carryAccidentals` prints accidentals as a score does, once a bar (`barAccidentals` in `notation.ts`). Without it, the
sign is repeated on every altered note.

### Writing (StaffEntry)
The value is a list of **columns**: each a note or a chord. All editing is a reducer,
[`entryModel.ts`](../../src/ui/components/StaffEntry/entryModel.ts): `(state, action, context) → state`, with an undo
stack. [`StaffEntry.tsx`](../../src/ui/components/StaffEntry/StaffEntry.tsx) only turns events into actions:
- **Click:** [`hitTest`](../../src/ui/components/StaffEntry/entryInput.ts) picks the nearest staff and column from the
  layout. Position = (middle-line y − click y) ÷ half a line spacing, rounded. `toggleAt` turns that into a pitch
  with `pitchAtPosition`, which applies the key signature (the B line in F major is B♭). Clicking a note selects it;
  clicking it again removes it. There's always a free column after the last note to click into.
- **Keys** ([`keyToAction`](../../src/ui/components/StaffEntry/entryInput.ts)): A–G add the nearest such note to the
  last one; ↑/↓ move by step (Shift: octave); #, = or + sharpen, - flattens (b is the note B), N naturals,
  R respells (D♯ → E♭ → F𝄫 …), Space starts the next column, Backspace deletes, Cmd/Ctrl+Z undoes.
- **Playing:** while focused (or while focus is in the piano dock), it listens to MidiService `chord` events and adds
  each as a new column, spelled by `spellNotes` for the key (PLAN §5). R fixes the spelling if needed.
- **Spelling buttons** (PLAN §5.3 two-step input, M2b): with a note selected, a row of its spellings (G♯ | A♭) appears
  under the staff (`spellingOptions`); clicking one dispatches `spell`. Double sharps and flats are left out unless the
  note already is one.
- **Melodies:** when a column holds one note (scales, melodic answers), each typed letter is the next note while
  there's room, rather than replacing the last one or a given starting note.

### Writing rhythm (M5b)
With a `rhythm` prop (`{ timeSignature, rhythmOnly?, bars? }`), StaffEntry writes durations too. The reducer
keeps a `rhythm` array beside `columns` (same index: duration, rest, tie), so the pitch editing above is unchanged,
and an *input value* (`state.input`: a note value, tuplets on or off) that new notes take.
- **Keys** (as in MuseScore): <kbd>3</kbd> 16th, <kbd>4</kbd> eighth, <kbd>5</kbd> quarter, <kbd>6</kbd> half,
  <kbd>7</kbd> whole; <kbd>.</kbd> adds a dot (then a second, then none); <kbd>0</kbd> makes the selected note a
  rest (or a note again); <kbd>T</kbd> ties it to the next; <kbd>U</kbd> turns triplets on or off (duplets in
  compound meters). The same actions are on a **palette** of buttons.
- **Rhythm-only staff** (the rhythm drills): each column holds one placeholder note (`RHYTHM_PITCH`), since
  only durations count. A number key *adds* a note of that value after the selected one (or at the end);
  <kbd>Space</kbd>, a click right of the last note, or any played key adds another of the same value. To change a
  note, select it (click, ←/→), delete it (the one before becomes selected) and type the new value. A rest keeps
  its column's note, so turning the rest off brings the note back.
- **Pitched staff with rhythm**: letters add notes with the input value; a number key changes the selected note's
  value too (so type the note, then its value). `lockedColumns` keeps a question's given notes, and their rhythm, as they are. (On a rhythm-only
  staff they can still be selected, as the place where the next note goes.) Melodic dictation's `Drill/MelodyAnswer` (M6b) uses it, starting
  from `initial` notes and their `initialRhythm`, and reports both `onChange` and `onRhythmChange`.
- Under the staff, [`rhythmStatus`](../../src/ui/components/StaffEntry/rhythmStatus.ts) counts beats: "1½ of 3
  beats written", "full", or "1 beat too many". It deliberately says nothing about *how* the rhythm is written,
  which is what the drills check. `entryRhythm(state)` gives the value as `RhythmEvent`s (`onRhythmChange`).
- Drawing: the free slot after the last note is a column without a duration, which `renderStaff` draws as a
  `GhostNote` (space, no ink) and `describeStaff` leaves out.

### Writing key signatures (KeySignatureEntry)
[`KeySignatureEntry.tsx`](../../src/ui/components/KeySignatureEntry/KeySignatureEntry.tsx) draws an empty `Staff`
and lays an SVG of ♯/♭ glyphs over it, using the layout `Staff` reports (middle-line y, line spacing, where notes
start). It doesn't use VexFlow's key signature, because the user may put accidentals in the wrong order or place,
and the checker needs to see exactly that. Its value is a list of `{ position, accidental }`.
[`keySignatureModel.ts`](../../src/ui/components/KeySignatureEntry/keySignatureModel.ts) holds the rules:
- **Click:** the line or space hit (same arithmetic as StaffEntry) gets an accidental of the current type.
- **Keys:** a letter puts the current type at its standard place for the clef (`keySignatureLayout` in
  `engine/notation.ts`, the same positions VexFlow uses); `#` and `-` switch type; `b` means "flats" only as the first
  key of an empty signature, otherwise it's the letter B. Backspace removes the last one.
- While it has focus, the computer-keyboard piano is paused (see [midi-and-input.md](midi-and-input.md)).

### The Live Namer (Sandbox)
[`SandboxPage.tsx`](../../src/pages/SandboxPage.tsx) takes the sounding (and latched) notes, asks the engine's
`nameNotes(midis, key)`, and shows the result on a grand `Staff` and in
[`NamerReadout`](../../src/ui/components/LiveNamer/NamerReadout.tsx). Roman numerals are drawn by
[`RomanNumeral`](../../src/ui/components/RomanNumeral/RomanNumeral.tsx) with stacked figures (V⁶₅). The key is the
[`KeySelect`](../../src/ui/components/KeySelect/KeySelect.tsx) choice, or "Auto", which uses `KeyTracker`.

### The progression builder (Sandbox, M6a)
[`ProgressionBuilder`](../../src/ui/components/ProgressionBuilder/ProgressionBuilder.tsx) keeps one string, the
progression as typed ("I vi ii6 V7:2 I"), and derives the rest from it with the engine's `parseProgression`: the
chords, their four-part voicing (`voiceProgression`, the drills' voicing), the numerals under a `LabelledStaff`,
each chord's function, and the steps `flowchartIssue` objects to. Palette buttons and played chords add their
numeral to the string; removing a chord writes the string again. So changing the key keeps the numerals and
moves the chords. While the text has a mistake, the last progression that read stays on the staff.
Played chords: the chord is the set of notes held when the last key went down, so letting go one key at a time
doesn't shrink it; with "Add each chord as I let go" it goes in when every key is up.

### Four voices (SatbEntry and the checker, M7a)
A grand-staff note with a `voice` makes [`renderStaff`](../../src/ui/components/Staff/renderStaff.ts) draw four
VexFlow voices (soprano and alto on the treble stave, stems up and down; tenor and bass below). A missing voice is a
ghost note, so columns stay aligned. `describeStaff` names each note's voice for screen readers.
[`SatbEntry`](../../src/ui/components/SatbEntry/SatbEntry.tsx) keeps columns of four slots (bass first) in the pure
reducer [`satbModel.ts`](../../src/ui/components/SatbEntry/satbModel.ts). Single keys fill the current column. A chord
played at once is added to the column where notes go when it fits; else it replaces that column if it holds the
column's notes (each at the same pitch, or an octave away in the same voice) or the column was laid out in advance
(a drill's given bass, a lesson's preset columns); else it starts a new column (M7c). Voices are assigned by register (`assignByRegister`); 1–4 select soprano…bass,
Shift+1–4 moves the selected note to that voice, which locks the column so later notes don't reshuffle it.
[`VoiceLeadingChecker`](../../src/ui/components/VoiceLeadingChecker/VoiceLeadingChecker.tsx) checks runs of complete
columns with the engine's `checkVoiceLeading` (`checkColumns.ts`), marks errors red and warnings amber (the `warning` mark, read out as "warning"), and labels
each chord with its numeral.

**Non-chord tones (M7b).** A voiced `StaffNote` may carry `nct: { pitch, onBeat }`: `makeSatbNotes` then draws the
voice's beat as two eighths, beamed (`Beam`), the NCT first when it's on the beat; a suspension (an NCT on the beat
the voice already sang) gets a `StaveTie` from the chord before. `columnX` is each column's first note. When the
alto and tenor both have eighths in a column, their beams point at each other across the gap between the staves:
`separateInnerBeams` (after the voices draw, before the beams do) gives both flat beams on shorter stems, the alto's
above the tenor's.
`describeStaff` says "alto F4 then E4". In `satbModel.ts` the state keeps `ncts` beside `columns` (in undo
snapshots too). An NCT follows its chord tone: `fitNcts` keeps it only while its voice holds the same note, so
it goes when the note is moved, respelled, replaced or re-sorted to another voice, and `assignVoice` moves it with
its note; `setNct` sets one, and `nctMenu(state, key)` lists what fits the
selected note (`engine/embellishment.ts`'s `nctOptions`), which `SatbEntry` shows as buttons when `offerNcts` is on.
With `notesLocked` (the embellish drill) only selection, NCTs, undo and Clear (back to the given notes) work;
Backspace removes the selected note's NCT. The checker plays a passage with NCTs on the audio clock
(`choraleSound`, `AudioService.playTimed`).

### Parts on their own staves (counterpoint, M7c)
`StaffModel.lines` draws parts with their own rhythms, top first, joined by a bracket: each line has a clef, a name
(written above its staff, 26px over the top line, clear of the treble clef) and notes with a value (`w`, `h`, `q`), a rest, a tie to the next note, a mark, and the
`slot` a click selects (`StaffLayout.columnX[slot]`). A note with no pitch keeps its place and draws nothing; with
`cursor` it draws a cross on the middle line (where the next note goes). [`renderLines.ts`](../../src/ui/components/Staff/renderLines.ts)
draws one VexFlow stave per bar per part, each bar as wide as its busiest part needs
([`lines.ts`](../../src/ui/components/Staff/lines.ts)), stretched to fill, and formats the parts bar by bar so
notes sounding together line up. A score wider than its box scrolls: the Staff draws it at `minLinesWidth` at
least, and the renderer clears the width VexFlow sets on the box. Since M7d a note may also be an eighth or a
sixteenth (`8`, `16`), and dotted (`dots: 1`); eighths and sixteenths in the same beat share a beam, made before
formatting. The first bar's notes start after the longest part name (`linesHead`), so a high note there doesn't
run into it. A bar's voice is counted in sixteenths, so a part may stop part-way through a beat (an excerpt of 2½
beats). Since M8a a note may carry text `above` and `below` it (NCT labels over a melody, numerals under a bass),
drawn as VexFlow annotations in the theme's ink; a bar widens to fit its labels, and the description reads them out
in brackets (`D5 quarter [PT]`).
Since M8b `StaffModel.barsPerSystem` (`Staff`'s `barsPerSystem`) wraps a long score into systems of that many
bars, each with its clef and key signature again, its own bracket, and the part names only on the first
(`systems`, `linesHeight(count, systemCount)`, `SYSTEM_GAP` leaving room for numerals under one system and labels
over the next); the phrase drill writes four bars a line, one phrase each. A label over a note inside the stave
(a cadence over a whole note) is lifted clear of the top line once the bar is formatted; over a stem going up,
VexFlow already places it above the stem.
Since M8c stems on a part staff go by where the notes sit (`stemDirection`): down on or above the middle line, up
below it; a chord by its note farthest from the middle; a beamed group all one way, from the note farthest from
the middle in the whole group (set on each note before `new Beam`). A staff-line note may be a chord: `also` lists
the other pitches (keys sorted low to high, an accidental per key); `describeStaff` reads "chord C4 E4 G4".
`fitBars` (with `barsPerSystem`) puts fewer bars on a system when that many would be wider than the box
(`minLinesWidth`); when even one bar is too wide (a bar of sixteenths on a phone), the staff is drawn at its own
width and the SVG scaled down to the box (a `viewBox`), so the pattern player's staff never scrolls. Only for
staves nobody clicks: the layout `onLayout` reports is in unscaled pixels. In a drill, a staff of parts and a timeline
stretch across the prompt (`.wide` in `Drill.module.css`): they measure their box, so in the prompt's column,
whose items line up at the start, they would otherwise shrink to nothing (PR 22 review).
[`StepGrid`](../../src/ui/components/StepGrid/StepGrid.tsx) draws a pattern's rhythm next to the staff: a row a
part, a cell a sixteenth, a block of rows a bar, the step sounding outlined.
[`CounterpointEntry`](../../src/ui/components/Counterpoint/CounterpointEntry.tsx) writes a counterpoint with the
pure reducer [`cpModel.ts`](../../src/ui/components/Counterpoint/cpModel.ts): one pitch per slot; a letter or a
played key writes the next note (the selected slot while it's empty, else the one after it), a click on the
counterpoint's staff puts a note in the nearest slot (on the selected note: takes it away), ←/→ select, ↑/↓,
accidentals and respelling change the selected note. [`CounterpointChecker`](../../src/ui/components/Counterpoint/CounterpointChecker.tsx)
runs `checkCounterpoint` as you write, marks errors red and warnings amber, lists them, plays both parts and can
write a solution.

## 3. Why it's built this way
- **Lazy VexFlow** (DECISIONS.md, M1): it's twice the size of the rest of the app. `vexflow/bravura` registers one
  music font instead of six.
- **Rules in the engine, drawing in the UI**: the rules get unit tests without a browser; VexFlow could be swapped.
- **A reducer for editing**: every edit (and its undo) is one tested function; components stay thin.
- **Rhythm beside pitches** (M5b): a parallel `rhythm` array rather than column objects, so the pitch editing and
  its tests didn't change; multiple voices come in M7.

## 4. Tools
- **VexFlow 5** (`vexflow/bravura`): music engraving to SVG. Low-level API (Stave, StaveNote, Voice, Formatter),
  rather than its `EasyScore` text format, because we build notes from data.
- **ResizeObserver**: tells the staff when its box changes width.
- **useReducer** with a context argument (clef, key, limits) closed over in the reducer function.

## 5. Changing it safely
- **New clef:** add it to `Clef` and `MIDDLE_LINE` in `engine/notation.ts`; VexFlow knows most clef names.
- **New mark colour:** add to `NoteMark` in `Staff/types.ts`, `readColours` in `Staff.tsx` and `MARK_WORDS` in
  `describeStaff.ts` (it must be named in text too).
- **New editing key:** `keyToAction` (+ a test in `entryInput.test.ts`) and, if it's a new action, `entryReducer`
  (+ `entryModel.test.ts`). Update the help line in `StaffEntry.tsx`.
- **Pitfalls:** VexFlow `keys` give the *line* (letter + octave); accidentals are separate modifiers, so
  `'e/4'` with a ♭ modifier is E♭4. Keys passed to a StaveNote should be lowest first, or modifier indexes won't
  match. Tests use a fake renderer, so check real drawing in the browser after renderer changes.

## 6. Try it yourself
1. Let <kbd>0</kbd> type a natural too, as some notation programs do. (Only `entryInput.ts` and its test change.)
2. Make the Live Namer's staff show the alternative reading's spelling when you hover an alternative. (Hint: the
   readout already has each reading's `chord.pitches`; lift the hovered one into `SandboxPage` state.)
