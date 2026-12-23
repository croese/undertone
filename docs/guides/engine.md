# The theory engine

## 1. What it does
`src/engine/` is the app's music theory: spelling notes, naming intervals, building scales and key
signatures, naming chords and Roman numerals. It's pure TypeScript (no React, no browser APIs, no libraries),
so everything is unit-tested and deterministic. Every other layer asks the engine; no component does theory
itself. See [ARCHITECTURE §3 Engine](../ARCHITECTURE.md#engine-srcengine).

## 2. How it works

### The key idea: a note is a *letter* plus an accidental, not a number
A MIDI keyboard sends numbers: 63 means "the black key between D and E". On paper that key is D♯ *or* E♭, and
which one matters: C–D♯ is an augmented 2nd, C–E♭ a minor 3rd. So the engine's basic type is a spelled pitch
([`pitch.ts`](../../src/engine/pitch.ts)):

```ts
interface Pitch { letter: 'C'|'D'|'E'|'F'|'G'|'A'|'B'; accidental: number; octave: number }
// accidental: -2 = 𝄫, -1 = ♭, 0 = ♮, +1 = ♯, +2 = 𝄪.  E♭4 = { letter: 'E', accidental: -1, octave: 4 }
```

The octave belongs to the *letter* (scientific pitch notation, book §1.3): B♯3 sounds the same as C4 but is
written in octave 3, a line lower on the staff. `pitchToMidi` goes from spelling to sound; going back is
ambiguous, so `midiToPitchCandidates(63)` returns every spelling (D♯4, E♭4, F𝄫4).

Two numbers do most of the work:
- **Staff step** (`staffStep`): `octave × 7 + letter index`. It counts lines and spaces, so it ignores
  accidentals. Interval *numbers* come from it.
- **Line of fifths** (`fifthsOf`): C = 0, G = 1, D = 2 … F = −1, B♭ = −2 …; each sharp adds 7. Key
  signatures, relative keys and "fewest accidentals" are all arithmetic on this number.

### Intervals ([`interval.ts`](../../src/engine/interval.ts))
`intervalBetween(a, b)`:
1. Order the notes by staff step (not by sound, so B♯3–C4 is a diminished 2nd).
2. **Number** = staff steps + 1 (C→E = 2 steps = a 3rd).
3. **Quality** = actual semitones minus the major/perfect size for that number: 0 → M or P, −1 → m (or d
   for perfect intervals), +1 → A, and so on.

`transpose(p, interval, 'up'|'down')` runs this backwards: move the letter, then pick the accidental that
gives the right number of semitones. That's why D♯ + M3 = F𝄪, not G.

### Scales and keys ([`scale.ts`](../../src/engine/scale.ts), [`key.ts`](../../src/engine/key.ts))
A scale is a list of intervals above the tonic (`major: P1 M2 M3 P4 P5 M6 M7`), so its spelling comes out right
by construction. A key's signature is its tonic's line-of-fifths number (minor: 3 less, the relative major's
signature). The **key collection** is the notes the key normally uses; in minor it's natural minor *plus*
raised 6̂ and 7̂, because the book treats both v/V and VII/vii° as diatonic in minor (§7.3).

`estimateKey(weights)` guesses a key from which pitch classes were played, using the Krumhansl–Kessler
"probe-tone" profiles: one number per scale degree saying how strongly it belongs to a major or minor key.
Rotating the profile to each of the 12 tonics and correlating it with what was played ranks all 24 keys.

### Chords ([`chord.ts`](../../src/engine/chord.ts))
`identifyChord(notes, key?)` returns every reading of a set of notes, best first:
1. Collect the pitch classes. Try each as the root against each **template** (major triad = P1 M3 P5, dominant
   7th = P1 M3 P5 m7, …). A template matches if the notes are exactly its pitch classes (a seventh chord may
   leave out a *perfect* 5th: G–B–F is G7 with the 5th omitted, but nothing is "+7 without its 5th").
2. **Spell** each match by stacking the template's intervals on a spelled root, trying every spelling of the
   root and keeping the one that fits the key best. The same keys 63-67-70 come out as E♭–G–B♭ in B♭ major
   but D♯–F𝄪–A♯ (V) in g♯ minor.
3. **Rank** the readings: exact spelling (written input) → complete before missing a 5th → triads/sevenths
   before sus and added-sixth chords → most notes in the key → root in the bass → fewest accidentals.
4. **Drop unhelpful readings** (`usefulReadings`): if the notes form a complete chord, no reading that needs an
   omitted 5th (B–D–F is B°, not "D°7/C♭ without its 5th"); and for symmetric chords (°7, +), only the roots that
   fit the key as well as the best one (B–D–F–A♭ in C major: B°7 and G♯°7/B; in c minor: just B°7). Written
   notes always keep the reading their spelling spells.

Inversion = which chord member is lowest; `figuredBass` turns that into "6", "6/4", "6/5", "4/3", "4/2".

### Roman numerals ([`roman.ts`](../../src/engine/roman.ts))
For a chord whose notes are all in the key: the degree is the root's letter distance from the tonic, the case
comes from the quality (upper = major/augmented, lower = minor/diminished), then the marks ° ø + M and the
figures: `V6/5`, `viiø7`, `IVM7`. The UI stacks the figures (V⁶₅).

**Secondary chords (M6a, book ch. 17–18).** A chord with a note outside the key gets a second try: is it the
V, V7, vii°, vii°7 or viiø7 *of* a diatonic chord? Only major and minor chords can be tonicized
(`tonicizable`): ii, iii, IV, V, vi in major; III, iv, V, VI and the subtonic VII in minor. `secondaryChord(key,
target, type)` builds one from the target's root: the dominant is a fifth above it, the leading tone a half step
below, and the chord quality fills in the rest (so vii°7/x always has the target's ♭6̂, viiø7/x only exists for a
major target). The analysis carries `applied` ("V" in V7/V) and the text `V6/5/ii`. A chord that's diatonic and
secondary at once (F7 in C minor is IV7, with the raised 6̂, or V7/VII) is named diatonically by `romanNumeral`;
`secondaryReadings` lists the other names, since only where it goes decides (book §17.3).

**Borrowed chords (mode mixture, book ch. 19).** Next, a chord in a major key whose notes all come from the
parallel minor (natural minor plus its raised 7̂, the major key's own leading tone) is named as it would be in
minor, with ♭ before a root that's lower than in major: ♭III, iv, ♭VI, ♭VII, ii°, iiø7, and vii°7 (B–D–F–A♭ in C)
(`mixtureReading`, `chromatic: 'mixture'`). It arrived in M6a because chapter 9.6 (the subtonic ♭VII in pop)
needs it. A minor key's borrowed major tonic, the Picardy third (§19.5), depends on where the chord is: anywhere
but the end it's V/iv, so `parseProgression` names it `I` only as the last chord (`picardyReading`).

**The Neapolitan (book ch. 20).** Then a major triad on ♭2̂, in either mode: labelled N, with figures (N6 is its
usual first inversion, N6/4), not ♭II (`neapolitanReading`; `parseRoman` reads `N6` and also `♭II6`).

**Augmented sixths (book ch. 21).** Last, the chords built on ♭6̂ with ♯4̂ above it: It+6 (♭6̂ 1̂ ♯4̂), Fr+6
(adds 2̂), Ger+6 (adds ♭3̂) and, in major only, EnGer+6 (the same notes as Ger+6 with ♭3̂ written ♯2̂). They're
four chord qualities in `chord.ts` (`it6`, `fr6`, `ger6`, `enGer6`, from `loweredSixth(key)`) that
`identifyChord` only tries in a key and for written notes spelled that way, because without a key their notes
*are* a dominant seventh: the book's own lead-sheet symbols for them are A♭7(no5), A♭7(♭5) (a new `dom7b5`
symbol quality) and A♭7 (§21.4). So `augmentedSixthReading` names a chord by its sounding pitch classes: a
played A♭7 in C, or the book's "E♭7" in G minor, is Ger+6. Ger+6 and EnGer+6 sound the same; only a written ♯2̂
makes it EnGer+6. `augmentedSixthChord(key, type)` and `parseRoman('Ger+6', key)` build them.

The order of the tries is the order the book introduces them: diatonic, secondary, borrowed, Neapolitan,
augmented sixth. So B–D–F–A♭ in C is vii°7 (borrowed). Played on a keyboard, a diminished seventh could be
spelled from any of its notes; among the spellings that fit the key equally, the one with its root in the bass
wins, so played G♯–B–D–F in C is G♯°7, vii°7/vi (a fixture case in ch19.json records this for D major).

**Reading numerals (M6a).** `parseRoman('V6/5/ii', key)` is the reverse: numeral, case, mark (° or `o`, ø, +,
M), figures (`65` or `6/5`), and an optional target after a slash. A slash then a digit is a figure, a slash then
a letter a target, so `V6/5/ii` is unambiguous. In minor, lower-case vii sits on the raised 7̂ and VII on the
subtonic, as the book writes them.

### Progressions and function ([`progression.ts`](../../src/engine/progression.ts), M6a)
Book §9.4's four functions by the root's degree: tonic (I), tonic prolongation (vi, iii), pre-dominant (IV, ii),
dominant (V, vii°). Secondary chords are dominants of their target; a cadential I⁶₄ before V is dominant; the
subtonic VII in minor has no function in the flowchart (it's V/III, or a pop dominant substitute, §9.6).
`FLOWCHART` lists the usual next chords per degree, and `flowchartIssue(from, to)` explains a step against it
("V → IV goes against the usual flow (dominant → pre-dominant)"), allowing the plagal IV → I and deceptive V → vi.
`circleOfFifths(key)` is §9.1's progression (I IV vii° iii vi ii V I; VII instead of vii° in minor), and
`parseProgression('I vi ii6 V7:2 I', key)` reads a progression for the builder, with lengths in beats.
`progressionPalette(key)` lists the builder's buttons in groups (triads, sevenths, common inversions, secondary
dominants and leading-tone chords, the Neapolitan and augmented sixths, and in major the chords borrowed from
minor); each button's text reads back through `parseProgression` as the same chord, which a test checks in four
keys. The Neapolitan and augmented sixths are chromatic pre-dominants (§21.8): any chord but a dominant may go to
them, and they go to V, the cadential I⁶₄ or a secondary chord of V. `voiceAnalysed(chords)` voices a parsed
progression with each chromatic chord's tendencies (`chordTendency`): a secondary chord's leading tone and 7th, an
augmented sixth's ♯4̂ (up) and ♭6̂ (down), N⁶ doubling its bass. The builder and the M6b drills use it; a
progression of diatonic chords comes out as `voiceProgression` always voiced it.

**Key changes (M6c).** A progression can change key: `parseProgression('C: I G: vi=ii V7 I', key)` reads a
key label (`G:`, `f♯:`, minor in lower case; `keyLabel`/`parseKeyLabel` in `key.ts`) and puts the chords after
it in that key. Each `ProgressionChord` carries its `key`. Right after a label, `vi=ii` is a pivot: the chord
is parsed in both keys and must have the same pitch classes (so an enharmonic pivot such as `Ger+6=V7` reads
too); spelled the same in both keys, it must have the same bass as well (`vi6=ii6`, not `vi=ii6`). The old
reading is kept in `pivot`. `formatProgression(chords, start)` writes chords back as text with the labels and
pivots, so removing a chord keeps the others in their keys; a pivot with no chord of its old key left before it
loses its old reading (`A: ii V7 I`). A progression that changes key labels its first chord too.

### Modulation ([`modulation.ts`](../../src/engine/modulation.ts), M6c)
`closelyRelatedKeys(key)` is book §22.3's five keys (the major and minor triads of the key, natural minor in
minor). `keyRelation(from, to)` names the new key from the old one ("the dominant", "the relative minor", "a
distant key") with its numeral: the new tonic's degree in the old key, ♭ or ♯ when it is altered, cased by
the new key's mode (D from C is II, A major from A minor is I; never a secondary-chord numeral such as V/V).
The relative, parallel, dominant and subdominant keys are always named; the supertonic, mediant, submediant
and subtonic only when the key is closely related (C to B major is VII, "a distant key": B is C's leading tone). `chromaticMediants(root, quality)` gives §22.7's four triads a 3rd away.
`pivotChords(from, to)` lists every chord with a name in both keys, built from the new key's palette (plus
V+ and vii°7) and read in the old key, respelled where a chord can be (a diminished seventh has four
spellings, an augmented triad three, V7 ↔ Ger+6). Each is `diatonic`, `chromatic` (borrowed, secondary or N
on one side) or `enharmonic` (respelled), and they're sorted that way, pre-dominants of the new key first and
plain triads before sevenths, so C → G starts with vi = ii (§22.4). A secondary dominant in both keys (V7/ii =
V7/V, §22.6.1) comes last among the chromatic pivots; a secondary leading-tone chord in both isn't listed. `pivotModulation` writes a short modulation through a pivot in the builder's syntax; a
test parses and voices every one between closely related keys and a few distant ones. The ch22 book fixture
checks closely related keys, chromatic mediants and four analysed modulations from §22.8.

### Figured bass ([`figuredBass.ts`](../../src/engine/figuredBass.ts), M6a)
`realizeFigures(bass, '6/5', key)` → the notes above a bass: figures are intervals above it, counted by letter,
each note taking the key signature, so in A minor `E 7` is E G B D and `E ♯7` raises the D. A lone accidental
alters the third (`E ♯` = E G♯ B, the dominant in minor). The abbreviations (6 = 6/3, 6/5 = 6/5/3 …) expand
first.

The other way round (M3), `diatonicChord(key, degree, seventh, inversion)` builds the chord on a degree by
stacking every other scale note. In minor it uses the raised leading tone for chords on 5̂ and 7̂ (V, vii°),
natural minor otherwise, as the book does.

### Voicing progressions ([`voicing.ts`](../../src/engine/voicing.ts))
For everything the app plays or shows in four parts (cadences before ear-training questions, the progression
builder, widgets, drills): the bass takes the chord's bass note low (E2–A3); the three upper voices are every
arrangement of chord tones with the soprano between E4 and G5, the tenor no higher than G4, the alto no higher than
D5, and adjacent upper voices within an octave. A shortest-path search (Viterbi: for every candidate, the cheapest
way to reach it from the previous chord's candidates) picks the whole sequence. Costs: a heavy penalty for any
parallel or contrary perfect 5th or octave between two voices (`parallelPerfects`) and for an augmented interval in
a voice (an augmented 2nd, F→G♯ in a minor, or an augmented 4th, F→B in IV–vii°; it needs spellings, not MIDI
numbers), then doubling costs (a doubled root is cheapest; a first-inversion triad doubling its bass, or a
diminished triad doubling its root, costs nearly as much as a broken rule, so V⁶ and vii° never double the leading
tone), a doubled 5th in a root-position major or minor triad more than a soprano a step off its ideal height (M7c),
a tenor more than a 12th above the bass more than any doubling choice but less than a rule (the checker's
`bassSpacing` warning, M7c), small ones for big moves and for everything moving with the bass, and a bonus for
soprano and bass moving apart. The last chord can be required to have a note on top (a PAC needs the tonic). Each candidate's MIDI numbers
and staff steps are worked out once, as the search compares every pair of candidates. Speed (M7a review): a
chord's candidates are cached by its spelled tones and bass, a candidate's tendency tones are worked out once
(`tendencyProfile`), a previous candidate already too costly to win is skipped (exact: no transition earns more
than a 2-point bonus), and the last 500 results are memoized (callers get copies).

**Tendency tones** (M6a, secondary chords; M7, diatonic dominants): `voiceProgression(chords, top, tendencies)`
takes, per chord, its leading tone and 7th (`dominantTendency(chord)`: the 3rd of V and V7, the root of vii°,
vii°7 and viiø7). Then a doubled leading tone or 7th, a 7th that doesn't fall by step and a leading tone in the
bass or soprano that doesn't rise by step all cost as much as a parallel, as does a voice a d5 above a
leading-tone bass that doesn't fall by step (it would make a P5 with the bass); a leading tone in an inner voice
may fall (it costs a little). Without tendencies from the caller, the 7th of any seventh chord still falls by step
(book §27.1). `voiceAnalysed` (progression.ts) gives every dominant its tendencies, diatonic or secondary.
`voiceSecondaryResolution(key, degree, chord)` voices a secondary chord and its target (`secondaryResolution`):
the target in root position, except V⁴₂/x → x⁶; vii°⁶₅/x and viiø⁶₅/x → x⁶ (their 7th is a 5th over the bass, and
both falling to x would move a d5 to a P5, or make parallel 5ths); and vii°⁴₂/x → x⁶₄ (its 7th, in the bass, falls
to the target's 5th). Resolutions are cached by key, target and chord.

### The voice-leading checker ([`voiceLeading.ts`](../../src/engine/voiceLeading.ts), M7)
`checkVoiceLeading(chords, key, rules?)` takes four-part chords (`FourVoices`: bass, tenor, alto, soprano; a voice
may cross another, so the order is the voices', not the pitches') with their readings if the caller knows them (a
drill's numerals), or names them itself (`identifyChord`, `romanNumeral`). It returns every `Violation`: the rule,
`error` or `warning`, the chord (for a motion, the chord it moves to, with `from`), the voices and a message naming
the notes. The rules (`RULES`, each with the book section that teaches it):

- **Chord by chord:** voice ranges (Open Music Theory's: S C4–G5, A G3–D5, T C3–G4, B E2–D4), spacing (more than an
  octave between soprano and alto or alto and tenor is an error; more than a 12th between tenor and bass a
  warning), crossing, a note outside the chord, a missing root, 3rd or 7th (only the 5th may go, and only in root
  position: otherwise a warning), a doubled leading tone or 7th, and doubling advice (root position doubles the
  root, a first-inversion triad its root or 5th, a diminished one its 3rd, a six-four chord its bass; vi after V may
  double its 3rd).
- **Between chords:** parallel 5ths and octaves (also in contrary motion), hidden 5ths and octaves in the outer
  voices with a leaping soprano, a diminished 5th opening to a perfect 5th with the bass, overlap, augmented
  melodic intervals (a chromatic half step, G→G♯, is fine), leaps of a 7th or more than an octave.
- **Tendency tones:** the leading tone of a dominant (`leadingToneOf`: V, V7, vii°, vii°7, diatonic or secondary)
  rises by step in the bass or soprano when the next chord has its target; in an inner voice it may instead fall
  to 5̂ (a warning otherwise); it may be held when the next chord contains it (V–Imaj7). A 7th falls by step, or is
  held (ii7 into I⁶₄); the 7th of V⁴₃ may rise with the bass into I⁶ (book §27.1). Neither applies when the next
  chord has the same root (V–V7).
- **Six-four chords:** `sixFourKind(prev, chord, next)` is cadential, passing, pedal or arpeggiated; any other is a
  warning.

- **Chromatic chords (M7b, book ch. 29):** the Neapolitan's ♭2̂ never rises, and N⁶ should double its bass; an
  augmented sixth's ♯4̂ rises to 5̂ (or falls to ♮4̂, the 7th, into V7) and its ♭6̂ falls to 5̂ when the next chord
  has 5̂ (`chromaticTendency`, an error); ♭6̂ in a borrowed chord falls by step when the next chord allows
  (`mixtureSixth`, a warning: the book says "whenever possible"). Augmented sixths get no doubling advice.
- **Non-chord tones (M7b, book ch. 28):** a `VoicedChord` may carry `ncts`, one
  [`Embellishment`](../../src/engine/embellishment.ts) per voice: a pitch on the beat (before the chord tone) or
  on the "and" (after it). `voices` stay the chord tones, so every rule above reads them as before;
  `checkEmbellishments` then reads the eighth-note grid. Each NCT must be one of the kinds (`classifyNct` names it
  from the notes before and after: passing, chromatic passing, neighbour, anticipation, escape, suspension,
  retardation, appoggiatura; `nonChordTone` otherwise), two at once must be consonant with each other (`nctClash`),
  and an NCT may not make parallel 5ths or octaves, a crossing or an augmented step on the grid. `nctKinds` names
  them for feedback.

`embellishment.ts` also has `nctOptions` (what fits one voice of one chord, with its pitch: the entry's
"pick and place" menu; spelled by the key, the raised 6̂ and 7̂ in minor when the line rises) and `choraleSound`
(the four lines with their eighths as timed notes; a suspension isn't struck again).

`TRIAD_RULES` (ch. 26) leaves out the seventh-chord rules; `ALL_RULES` is ch. 27 on. `voiceLeadingErrors` keeps the
errors, which fail an answer. Every four-part lesson example passes the checker with no errors
(`lessonVoiceLeading.test.ts`), and so do the app's own voicings of common progressions (`voiceLeading.test.ts`).

### Species counterpoint ([`counterpoint.ts`](../../src/engine/counterpoint.ts), M7c)
An exercise is a cantus firmus (whole notes, one per bar), a mode (`{ final, mode }`: the church modes, plus major
and minor), a species (1–4) and which part is on top. Each species has a fixed rhythm, so a counterpoint is just a
pitch per slot (`CpLine`, `null` for one not written): `slotCount` and `cpRhythm` lay the slots out in bars (second
species two halves a bar, third four quarters, fourth a half rest and then halves tied over each barline; the last
bar a whole note). `modeKey` gives the key signature (the parent major's), `leadingTone` the note the cadence
raises (none in phrygian), `allowedNotes` the mode's notes and its raised 6th and 7th.

`checkCounterpoint(exercise, line)` reads a complete or partial line (a rule waits for the notes it needs) against
book §30.2–30.5: the start and end, the cadence formula for each species, consonance on strong beats, passing
tones on weak ones (in third species also neighbours and the cambiata), suspensions in fourth species, parallel
and direct perfect consonances across each barline, 5ths or octaves on successive downbeats (second species, with
the book's exception for a leap of a 4th), runs of 3rds and 6ths, leaps, repeated notes, outlined tritones and
notes outside the mode (the raised 6th and 7th where a cadence needs them). Each finding is an error or a warning (`CP_RULES`), with the slots to mark
and a message. `solveCounterpoint` finds a line with no findings by depth-first search, steps before leaps, in a
random order, restarting when a search runs long; `counterpointSound` plays both parts with ties held;
`cpStaffLines` gives the two parts as staff lines (the upper first, clefs by register, each written note with its
slot), and `spellInMode` spells a played key as a note of the mode.

### Melodies with rhythm ([`melody.ts`](../../src/engine/melody.ts), M7d; its own module since M8a)
A `MelodyNote` is a pitch (or `null`, a rest) with a `Duration` and an optional tie, written as text like
`r/16 C5/16 D5/8. E5/q~ E5/8` (`parseMelody`, `formatMelody`). `shiftSteps` moves a pitch along a scale;
`moveToKey` moves a whole melody to another key by the exact interval between the tonics, the new tonic in the
nearest octave. `melodyStaffLine(name, clef, notes, marks, labels)` puts a melody on a staff, with optional text
above and below each note; `melodyClef` picks treble or bass by the middle of the range; `melodySound` puts it on
the audio clock, ties held.

### Non-chord tones in a melody ([`nct.ts`](../../src/engine/nct.ts), M8a)
A melody over chords (book ch. 10). The chords are text, a numeral and a length each (`parseHarmony("I/h V7/q.
I/q", key)`, numerals by `parseRoman`). `readMelody` reads every note against the chord sounding at its onset:
in the chord, a chord tone; otherwise a non-chord tone named by its shape, from how it's reached and left (the
same note, a step or a leap, and which way) and whether it's accented. `motion` judges by letters and by sound:
when they disagree, as in a diminished 2nd or 3rd (B♭–A♯, C♯–E♭) or an augmented 2nd (F–G♯), the move is `odd`,
and no NCT is reached or left that way; `describeReading` names the interval. The table is in the module's header.
Pairs come first: a step to one side, then the other side, then back between them is a double neighbour, and two
NCTs filling a 4th between chord tones are two passing tones. An anticipation must be left by the same note, as a
chord tone of a *different* next chord. A suspension's figure is the generic interval above the chord's bass, a
2nd written as 9 (9–8, 7–6, 4–3). A note with no type's shape is `unexplained`.

**Accent** (DECISIONS "M8a, made while building"): a note is accented when its onset has more metric weight
than the next note's (`metricWeight`: beat 1 > beat 3 > beats 2 and 4 > the "and"s > the rest), and only if it
starts on a beat: a note on an "and" is never accented. The book defines
accent by beat; comparing with the next note covers eighths and held notes the same way. `beatName` words an
onset ("bar 2, the "and" of beat 1"). `describeReading` says why a note reads as it does. The incomplete neighbour
is "the leftover shape" (DECISIONS "M8a decisions"): reached by leap, left by step, unaccented; accented, the same
shape is an appoggiatura.

`harmonyBass` writes each chord's bass note, the first near D3 and each next in the nearest octave; never below
C2; given the melody, each note's octave is the one with room for two accompaniment notes, then within an octave of
the last bass note, then the nearest. `harmonySound`
plays the chords as block chords, each tone in the lowest place above both the bass sounding at the chord's start
and C3, and below the lowest melody note sounding during the chord (a tone with no room there is left out);
given the key too, it leaves out the note a suspension or appoggiatura resolves to. `outerVoiceFaults(melody, bass,
spans, key)` lists part-writing faults between melody and bass: parallel 5ths or octaves (similar motion) where
the chord changes, a leading tone at V→I that doesn't rise to the tonic, melodic 7ths. The drill throws away
melodies with any, and `lessonMelody.test.ts` holds the lessons to it. `prettyNumeral` sets figures as superscripts and subscripts for staff labels.

### Melodic alteration ([`motive.ts`](../../src/engine/motive.ts), M8a)
The book's alterations of a motive (§11.2), each a function of the notes and key: `transposeSteps` (along the
scale), `invert` (about the first note: tonal along the scale, or real by exact intervals), `retrograde` (the
notes and rhythm backwards; a tie joins the same two notes as before), `augment` and `diminish` (every value
doubled or halved; they throw beyond a whole note or a 32nd), and the inexact ones: `changeInterval`,
`changeRhythm`, `ornament` (a note split in two, the second half a passing or neighbour note) and `extend` (notes
added at the end, stepping on the way the motive ended). `exactReadings(a, b,
key)` lists every exact alteration that turns `a` into `b`; the drill uses it to make sure a question has one
answer.

### Timelines ([`timeline.ts`](../../src/engine/timeline.ts), M8b)
A `Timeline` is rows of labelled spans over a piece, in beats (`start`, `end`, `label`, an optional `detail`), with
the beats per bar and the seconds per beat. `beatAt(t, seconds)` turns time since the start into a beat (`null`
before 0 or past the end); `spanAt(row, beat)` finds the span sounding (−1 for none). `sequence` lays labelled
lengths end to end, `sliceTimeline` cuts a window out (spans clipped, the window moved to 0), and `barsText` words a
span ("bars 5–8"). It holds no sound and no time of day: the UI turns the audio clock into a beat with it.

### Phrases, cadences and periods ([`phrase.ts`](../../src/engine/phrase.ts), M8b)
Book ch. 13. `cadenceAt(spans, melody, key)` names how a phrase ends from its last two chords and the melody's
last note: V–I with 1̂ on top and both chords in root position is a PAC, any other V–I an IAC, ending on V an HC,
IV–I a plagal cadence, V–vi deceptive (vii°–I is imperfect). `explainCadence` says why. A phrase is summed up as a `PhraseInfo`: an
opening id (phrases with the same opening are "a" and "a′", `phraseLetters`) and its cadence.
`classifyPhrases` follows §13.8:
- two phrases are a **period** when the second ends more conclusively (`conclusiveness`: PAC 3, IAC and PC 2,
  HC and DC 1), **parallel** when they open alike, **contrasting** when not; three phrases the same way are an
  asymmetrical period;
- phrases whose last cadence is an HC make no period: a **phrase group** when some of them open alike, a
  **phrase chain** when none do;
- four phrases are a **double period** when the third opens like the first and the fourth cadence is above all the
  others, or a **repeated period** when phrases 2 and 4 end alike and each pair is a period.
`explainForm` gives the reasons in words. The tests use the book's §13.9 answers.

### Pop forms ([`popForm.ts`](../../src/engine/popForm.ts), M8b)
Book ch. 12. A `PopSection` is a kind (verse, chorus, bridge, …), a name and its bars, one chord numeral each, or
two joined by `-` (`"ii-V"`). `isClosed` says whether a section ends on the tonic, or is a blues chorus with a turnaround (it closes on I in
bar 11; the V in bar 12 is a link back, not an ending); `explainOpenClosed` says why.
`chordLetters` letters sections by their chords (the same bars, the same letter), and `classifyPopForm` names the
form: **AABA** (32-bar song form), **ABAC**, the **twelve-bar blues** (`isTwelveBarBlues`: I I I I IV IV I I V IV
I I, a quick change to IV in bar 2 and a turnaround V in bar 12 allowed), and verse–chorus, **simple** when verse
and chorus share their chords, **contrasting** when not. `explainPopForm` gives the reasons, naming a blues's
quick change (`hasQuickChange`) and turnaround (`hasTurnaround`) and which choruses have them. `aCadence` in
`phrase.ts` gives a cadence's name with its article ("an imperfect authentic cadence", "an HC").

### Jazz chords ([`jazz.ts`](../../src/engine/jazz.ts), [`jazzVoicing.ts`](../../src/engine/jazzVoicing.ts), M9a)
Book ch. 31.1–31.7. A jazz chord isn't one of `chord.ts`'s qualities but a list of **members**, each a number from
the major scale of the root and an alteration: C7(♯9) is 1, 3, 5, ♭7, ♯9. `parseJazzSymbol('Cm11')` reads a symbol:
the triad, the 7th (minor unless Δ), every odd number up to the one given, then the brackets. An altered 5th or 9th
replaces the plain one; ♯11 sits beside the 5th; `sus` swaps the 3rd for the 4th. A symbol it can't read throws
with a reason to show the learner.

Each chord has two spellings: `tones` by the rule (♯9 of C is D♯) and `shown` as usually written (E♭: a ♭10).
`acceptsSpelling` takes either, so a write answer isn't marked wrong for the choice.

`identifyJazz(midis, key)` tries every root and known type: all held notes must belong, and only the root and the
plain 5th may be missing. Lower cost is better: root in the bass (before anything else), nothing left out, few
alterations. `nameNotes(midis, key, { jazz: true })` uses it when there's no ordinary reading; triads and sevenths keep
theirs in every inversion, except that a complete m7 or ø7 in first inversion is a 6th chord (C6, with Am7/C as
`ordinary`), and a 7(♭5), whose notes are also the 7(♭5) a tritone away, is named from its root in the bass (`byBass`,
using `identifyChord`'s `everyRoot`, which keeps symmetric chords' roots that fit the key less well).

`voiceJazz(chords, style, start)` gives each chord its candidate voicings (which guide tone is lower, which
octave) and finds the path whose upper notes move least (`movement`), by dynamic programming: the best way to reach
each candidate of a chord needs only the best ways to reach the chord before. A spread voicing never has a 3rd right
above a root below C3 (`CLEAR_THIRD`).

### Chord-scales and ch. 32 ([`chordScale.ts`](../../src/engine/chordScale.ts), [`sonority.ts`](../../src/engine/sonority.ts), M9b)

`fittingScales(chord)` follows the book's §31.10. Take GΔ7(♯11): its notes are 0, 4, 6, 7 and 11 half steps above G.
Every scale in `MATCHED` that has them all fits, unless it puts a major 3rd in a minor chord: here only Lydian,
0 2 4 6 7 9 11. (`MATCHED` is every scale of whole and half steps with no two half steps in a row.) `chordGaps` finds 0–4
and 7–11 and how the fitting scales fill each (2; 9). `usualScales` keeps the book's choices where more fit. `scaleOverChord` spells the scale, keeping the
chord's own spellings.

`readStack(notes)` compares neighbours by letter: all 4ths is quartal, even when one is augmented. `planeExactly`
moves a shape by the melody's interval, `planeInKey` by its number of scale steps, and `readPlaning` tells which.

### Pitch-class sets ([`setTheory.ts`](../../src/engine/setTheory.ts), M9c)

Here notes *are* numbers, 0 to 11. Take B G D E♭. `orderings` lists the four ways to write them rising, each with its
distances from the first note: [11, 2, 3, 7] has 3, 4, 8. `findNormalForm` sorts them by the last distance (the span),
then the one before, and so on; [7, 11, 2, 3] also spans 8, but has 4, 7, 8. `findPrimeForm` does that for the set and
its inversion, moves both to 0 (0 3 4 8 and 0 1 4 8) and keeps the smaller by the same comparison: (0148).

`FORTE_TABLE` is the only data, because Forte's numbering can't be worked out. `SET_CLASSES` computes the rest, and the
tests check it against all 4,095 possible sets. `operationsBetween` just tries all 24 operations. `readSet` reads typed sets, and adds a `note` when
it had to choose a reading: "0 1 4 E" is 11, "C E G" the note E. `spellPcs` picks note
names only so that a set is readable on a staff.

### Tone rows ([`toneRow.ts`](../../src/engine/toneRow.ts), M9d)

A form is a kind and a number. Take the row 0 3 1 8 … 5 and RI₅. `rowForm` first makes I₅: each note is the row's first
note minus this one, plus 5, so 5 2 4 9 … 0. Then it reverses that: 0 … 9 4 2 5, which *ends* on 5. `formsMatching` goes
the other way by trying all 48, and returns two names for a row that mirrors itself. `rowMatrix` is the inversion down
the side, with a P form from each of its notes. `findRowProperties` cuts the row into groups and compares their set
classes from `setTheory.ts`.

### Minimalist processes ([`process.ts`](../../src/engine/process.ts), M9d)

A pattern is a list of steps. `processStages` makes its versions: [1], [1 2], [1 2 3] for adding. For phasing,
`phaseSections` lays out the cycle: hold, slide, hold one step ahead, and so on. In a slide the second player fits one
more step into the same time, so they arrive exactly one ahead. `secondPlayerAt` gives their place at any beat, for the
display, and `phaseNotes` gives the sound; both come from the same sections.

### Binary, ternary, sonata and rondo forms ([`form.ts`](../../src/engine/form.ts), M8d)
Book ch. 24–25. A piece is sections (`FormSectionInfo`: phrases, `repeated` for a reprise), each phrase only what
the forms need (`FormPhraseInfo`): its opening and ending ids (alike or not), its cadence and the key it cadences
in, a degree of the tonic (`KeyDegree`: I, ii, iii, IV, V, vi). `classifySmallForm` takes two or three sections:
**ternary** when the third restates the first phrase for phrase and the middle is at least as long and closes with
an authentic cadence; else **rounded** binary when the second half starts with a different opening, brings back the
first one later and ends in I; else **balanced** when the first half ends authentic away from I and the second ends
with the same ending in I; else **simple**. `continuity` is sectional when the first section ends authentic in I;
`followsBinaryPrinciple` when it ends authentic elsewhere and the piece ends in I; `smallFormName` puts it together
("two-reprise continuous rounded binary"). Large forms (`LargeSectionInfo`: a theme letter, or `Dev`, and its key)
go by `letterScheme`: A B A C A and A B A B A are five-part rondos, A B A C A B A seven-part, A B A Dev A B A a
sonata rondo, A B Dev A B a sonata and A B A B a sonatina; every A must be in I, and a sonata's or sonatina's B
first away from I, then in it. Each has an `explain…` function for feedback.

### Accompaniment patterns ([`texture.ts`](../../src/engine/texture.ts), M8c)
Book ch. 14. A pattern (`ACCOMPANIMENTS[id]`) is a cycle of 16 or 32 sixteenth steps in 4/4 and its parts. A part
has a role, `chord`, `bass`, `broken` (one line through the chord, in the order `order` gives: Alberti 0 2 1 2) or
a drum (`kick`, `snare`, `stick`, `hat`, `clave`, each with its General MIDI note in `DRUM_NOTES`), and its
`onsets`. A note lasts until the part's next onset unless `length` says less (`partLengths`); `play` is how long
it sounds, when a chord is written as a quarter but played detached. `stepValues(start, length)` writes a length as
tied notes that start where the usual notation allows (a quarter on a beat, a half on beat 1 or 3, never across a
bar line): the "1 (2) &" rhythm's second chord is an eighth tied to a half. The son clave is `[0, 6, 12, 20, 24]`
over two bars (3–2). A bass `order` picks the root (0), fifth (1) or third (2) at each onset. The chorale texture
plays over its own harmony, two chords a bar (`TextureProgression.chorale`). `StepGrid` is the grid the UI
draws: a row a part, its onsets.

### Stem direction ([`notation.ts`](../../src/engine/notation.ts), M8c)
`stemDirection(positions)`: the note farthest from the middle line decides, down when it's above (or on the line),
up when below; equally far above and below goes down (Gould). One note, a chord or a beamed group: pass all their
staff positions.

### Invention expositions and fugal answers ([`fugue.ts`](../../src/engine/fugue.ts), M7d)
Melodies come from `melody.ts`.

`fugueAnswer(subject, key)` answers a fugue subject (book §30.8). A real answer is every note a perfect 5th up
(`realAnswer`). A tonal answer changes the subject's **head**: the opening notes on 1̂ and 5̂ (the key's own,
not chromatic ones), with any step-neighbours that come back (C–B–C), up to the first other note. Each 5̂ in the
head goes up a 4th instead, to 1̂; everything else goes up a 5th, so after the head the answer is in the dominant,
accidentals and all (in C minor, B♮ → F♯ and A♭ → E♭). It returns the notes, `tonal`, the `changed` indices and
where the head ends. Neither the book nor Wikipedia spells the head out beyond the first notes; this is the usual
textbook rule (DECISIONS "M7d decisions").

`inventionExposition(theme, key, options)` lays out the book's four-bar plan (§30.7) from a one-bar theme and the
note it lands on: the theme in the upper voice (I), in the lower an octave down (I), both again a 5th up along
the scale (V), then the tonic with 3̂ a 10th above. The voice without the theme holds the note its statement
landed on. The book's adjustments are `options`: `landing` puts the bass on 5̂ at bar 3 and on 1̂ at bar 5
(nearest to where the theme landed), and `raised` uses ↑6̂ and ↑7̂ in the statements over V in minor. Each change
is listed in `adjustments` (bar, voice, note indices, from and to). Octave moves are exact; moves by a 5th take
each letter's accidental from the scale.

### Spelling played notes ([`spelling.ts`](../../src/engine/spelling.ts))
PLAN §5's strategy 2, for when nothing says what was meant (the Sandbox, MIDI entry on the staff):
1. If the notes form a chord, spell them as that chord.
2. Otherwise each note on its own: the key's own note if it has one; else the conventional chromatic spelling
   (major: ♭2̂ ♭3̂ ♯4̂ ♭6̂ ♭7̂; minor: ♭2̂ ♮3̂ ♯4̂).
3. No key → C major's conventions.

Drills don't need this: they know the expected answer, compare MIDI numbers, and show the expected spelling.

### Rhythm and meter ([`rhythm.ts`](../../src/engine/rhythm.ts), M5)
Durations are **ticks**, integers, so sums are exact: a whole note is `WHOLE` = 3840 ticks, a number chosen so
every value down to a 32nd, double-dotted or inside a triplet, duplet or quadruplet, is whole. A dot adds half
(`h.` = 2880), a tuplet scales by `normal / actual` (a triplet eighth is 480 × 2/3 = 320).
- `meterOf(timeSignature)` follows book §4.4: a top number of 2/3/4 is *simple* (the beat is the bottom
  number's value), 6/9/12 is *compound* (the beat is a dotted note, e.g. a dotted quarter in 6/8, and there are
  top ÷ 3 beats). 5/4 and 7/8 return null: the book doesn't classify them.
- `parseTimeSignature` also reads `C` and `C|` (4/4 and 2/2, drawn with their signs) and an uneven bar with its groups, `5/8:3+2`.
  `groupStarts` says where the groups begin; `beamGroups` beams by them in eighths, and by the quarter in 5/4.
- `bars`, `beamGroups` and `onsets` can start partway into a bar, for a pickup: `pickupStart` gives the place.
- `parseRhythm('q. 8 3[8 8 8] h~ 8 r8')`: the text format used in drill JSON, lessons and tests (`.` dots, `r`
  rests, `~` ties, `3[…]` / `2[…]` / `4[…]` tuplets).
- `beamGroups` beams eighths and shorter within one beat ("beam to show the beat", §4.6), and each tuplet on its own.
- `tupletGroups` splits a run of tuplet notes into whole groups. When it can be read two ways (`3[q 8 8 q]`), the shortest groups win.
- `notationIssues` lists what's wrong: too long or short, a note across a bar line, a beam that hides the beat in
  every convention (`isAcceptedBeamGroup` lets through beams within a beat and whole-beat beams that don't cross
  the middle of a quadruple bar, such as half-bar beaming in 4/4), or a
  note starting off the beat that hides the middle of a quadruple bar (or any beat in a compound meter). A
  quarter on the "and" of 1 in 2/4 is fine: the book accepts that division-level syncopation. Rests are
  stricter (`restHidesBeat`): a rest may not cross any beat, except a half rest on beat 1 or 3 of 4/4 and a dotted
  rest filling one compound beat.
- **Bar rests:** a whole rest at the start of a bar fills the whole bar in any meter (`isBarRest`), so `rw` is a
  full bar of 3/4 or 6/8. `onsets`, `eventsTicks` and `soundingNotes` take the time signature for this; without
  one, every event lasts its written value. Pass it whenever a rhythm is checked, counted, timed or drawn.
- `rhythmTiming` turns events into seconds at a tempo in the meter's beat (ties joined, rests dropped).

### Notation, naming and key detection
- [`notation.ts`](../../src/engine/notation.ts): staff geometry as theory. A *position* counts steps from the middle
  line (0), so `pitchAtPosition(0, 'treble', F major)` is B♭4: the key signature decides the accidental when you click
  a line. `displayedAccidentals` prints an accidental only where the note differs from the signature (a ♮ if the
  signature would alter it). The renderer in `ui/` asks these questions and draws; it makes no notation decisions.
- [`namer.ts`](../../src/engine/namer.ts): what the Sandbox shows for held notes: a note with its degree name, an
  interval (and its simple form if compound), or the ranked chord readings with Roman numerals.
- [`keyTracker.ts`](../../src/engine/keyTracker.ts): each note adds 1 to its pitch class; weights halve every 20 s,
  so old music fades. After 5 notes it asks `estimateKey`, and it only switches keys when the new one correlates at
  least 0.05 better, so a single chromatic note doesn't flip the display. Time is passed in, which keeps it pure.

## 3. Why it's built this way
- **Own code instead of `tonal`** (DECISIONS.md, M1): tonal's notes are strings without our letter/accidental/octave
  model, and its chord detection isn't ranked the way the Live Namer needs. ~1,300 lines we test against the book
  were easier than a translation layer.
- **Intervals stored as data** (`'M3'` strings in scale and chord templates) so scales and chords are tables, not
  code, and spelling is never a separate step.
- **Ranking, not a single answer**: many note sets really are ambiguous (C–E–G♯ is C+, E+ or A♭+), and showing
  the alternatives is part of the teaching (PLAN §5).

## 4. Tools
- **Vitest** with `describe.each`/`it.each` for table-driven tests.
- **`import.meta.glob`** (a Vite feature that works in Vitest) loads every `tests/fixtures/book/*.json` file, so a new
  chapter's fixtures run without touching the test code.
- Coverage: the engine must stay at ≥ 90% (`vite.config.ts` thresholds); it's at about 100% lines.

## 5. Changing it safely
- **Add a chord type:** one line in `TEMPLATES` in `chord.ts` (intervals + suffix), aliases in `SUFFIX_ALIASES`, then
  tests in `chord.test.ts`. If it has a Roman numeral, add its mark in `roman.ts`.
- **Add a scale:** one entry in `SCALE_INTERVALS`.
- **New chapter:** add `tests/fixtures/book/chNN.json` first (see the existing files' `notes` for how cases are
  chosen), watch them fail, then implement.
- **Add a chromatic chord kind (M6b):** extend `romanNumeral`'s fallback after `secondaryReadings`, give the
  analysis a way to say what it is (as `applied` does), and teach `parseRoman` its prefix (♭VI, N6, It+6).
- **Pitfalls:** the octave belongs to the letter (C♭4 is MIDI 59); minor keys accept raised 6̂/7̂; ranking changes
  can quietly change what the Live Namer shows, so `book.test.ts` checks both written and played (MIDI) input.

## 6. Try it yourself
1. Add a `dom9` chord (P1 M3 P5 m7 M9, suffix "9"). `matchTemplate` compares pitch classes, so the 9th works as
   a 2nd. Which existing readings would it compete with, and what `rank` should it get?
2. In `spelling.test.ts`, check what `spellNotes([61, 65, 68])` gives with no key, then in `key('f♯', 'minor')`.
