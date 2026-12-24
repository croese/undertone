# Undertone — Content Sources

Sources used for lesson content, with what each license allows. See `docs/PLAN.md` §8 for how to write
lessons. Add new sources here **before** using them. Check each source's license page if unsure.

Lesson content in this project is licensed **CC BY-SA 4.0**; code is **MIT**.

| Source | URL | License | Allowed use |
|---|---|---|---|
| Robert Hutchinson, *Music Theory for the 21st-Century Classroom* | https://musictheory.pugetsound.edu/mt21c/MusicTheory.html | GNU FDL | **Backbone** (chapter order, topics). Structure + links only; don't copy or adapt text. |
| Mark Gotham et al., *Open Music Theory* v2 | https://viva.pressbooks.pub/openmusictheory/ | CC BY-SA 4.0 | Main supplement. May adapt text and examples with attribution. |
| Catherine Schmidt-Jones, *Understanding Basic Music Theory* | https://open.umn.edu/opentextbooks/textbooks/257 (read on LibreTexts: https://human.libretexts.org/Bookshelves/Music/Music_Theory/Understanding_Basic_Music_Theory_(Schmidt-Jones)) | CC BY 3.0 (LibreTexts copy) | May adapt with attribution (fundamentals). |
| Andre Mount, *Fundamentals, Function, and Form* (+ student workbook) | https://milnepublishing.geneseo.edu/fundamentals-function-form/ | CC BY-NC 4.0 | Reference + "Further reading" links only. |
| Stefanie Acevedo & Toby W. Rush, *Music Theory 21c* | https://tobyrush.com/book/ | CC BY-NC-SA 4.0 | Reference + links only. |
| Toby W. Rush, *Music Theory for Musicians and Normal People* | https://tobyrush.com/theorypages/ | CC BY-NC-ND 4.0 | Links only. |
| Wikipedia | https://en.wikipedia.org | CC BY-SA 4.0 | May adapt with attribution; verify against a textbook. |
| musictheory.net, teoria.com and similar | — | Copyrighted | Links only. |

## Where lessons link
Each lesson's "Further reading" lists the matching pages of every source above (`src/content/reading.ts`), and
only links that were checked to exist. *Open Music Theory* and Mount's book are linked on their LibreTexts copies
(https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.) and
https://human.libretexts.org/Bookshelves/Music/Music_Theory/Fundamentals_Function_and_Form_(Mount)), same
text and license: their Pressbooks sites refuse automated link checks. Toby Rush's theory pages load their links
by script, so lessons don't link them individually.

## Musical material
- **Fux's cantus firmi** (*Gradus ad Parnassum*, 1725): public domain. `src/content/cantusFirmi.ts` follows the
  pitches of the transcription in *Open Music Theory* 2e, "Gradus ad Parnassum Exercises" (CC BY-SA 4.0), credited
  there and in lesson 30.1. The original cantus firmi and every counterpoint in the chapter 30 lessons were written
  for Undertone (M7c).
- **Fugue subjects and invention themes** (`src/content/fugueThemes.ts`, M7d): written for Undertone; none is a
  quotation. Lesson 30.8 quotes the opening eighth rest and first five notes of the subject of Bach's Fugue in C minor (WTC I, BWV 847,
  public domain), the book's own example, transcribed from memory and checked against the book's description
  (the subject falls a 4th where the answer falls a 5th). Bach's inventions are named and linked, not quoted.

- **Harmonic dictation** (`src/content/lessons/ch09/harmonic-dictation.mdx`, M10): an extra the book doesn't have, written
  for Undertone with its own examples; the drill's progressions are generated. *Foundations of Aural Skills* (Chenette)
  would be a good link, but its site refused automated access on 2026-12-19, so its pages and license are unchecked.

- **Performance markings** (`src/content/lessons/ch04/performance-markings.mdx`): an extra the book doesn't have, adapted from *Open
  Music Theory* 2e, 1.07 (CC BY-SA 4.0) and *Understanding Basic Music Theory* 2.8, 2.9, 3.1 and 3.2 (CC BY 3.0), reworded and
  credited in the lesson. Its examples, and those added to chapter 1, are original.

- **Chapter 2**: the additions to its three lessons are adapted from *Open Music Theory* 2e, 1.05 and 1.12 (CC BY-SA 4.0), and
  *Understanding Basic Music Theory* 6.2 and 6.3 (CC BY 3.0), reworded and credited in each lesson. Lesson 2.3 plays the ends of
  the first two phrases of the "Ode to Joy" theme (Beethoven, Symphony No. 9, 1824, public domain), moved to C major.

- **Chapter 3**: the additions to its lessons on minor scales and minor key signatures are adapted from *Open Music Theory* 2e,
  1.13 (CC BY-SA 4.0), and *Understanding Basic Music Theory* 6.4 (CC BY 3.0), reworded and credited in each lesson. Lesson 3.1
  plays the opening of "Frère Jacques" (traditional, public domain) in C major and C minor. The other examples are original.

- **Chapter 4**: the additions to its lessons are adapted from *Open Music Theory* 2e, 1.09 (CC BY-SA 4.0), and *Understanding Basic
  Music Theory* 2.5–2.7 (CC BY 3.0), reworded and credited in each lesson. The conducting patterns are drawn for Undertone. The
  lessons play short openings of "Twinkle, Twinkle, Little Star", "Frère Jacques", "London Bridge", "Row, Row, Row Your Boat" and
  "My Bonnie Lies over the Ocean" (traditional, public domain) and Scott Joplin's "The Entertainer" (1902, public domain), whose
  second bar is made simpler. The other examples are original.
- **Chapter 5**: the additions to its lessons are adapted from *Open Music Theory* 2e, 1.15 (CC BY-SA 4.0), and *Understanding Basic
  Music Theory* 6.5 (CC BY 3.0), reworded and credited in each lesson. The method for naming an interval by ear is Undertone's own.
  The lessons play short openings of "Twinkle, Twinkle, Little Star", "Auld Lang Syne", "My Bonnie Lies over the Ocean" and "This
  Old Man" (traditional, public domain), and name a few other tunes without playing them. The other examples are original.
- **Chapter 6**: the additions to its lessons are adapted from *Open Music Theory* 2e, 1.16 and 1.18 (CC BY-SA 4.0), and
  *Understanding Basic Music Theory* 7.4 (CC BY 3.0), reworded and credited in each lesson. The methods for hearing chords and
  inversions are Undertone's own. The lessons play the openings of "The Star-Spangled Banner" (tune by John Stafford Smith, about 1775)
  and "Amazing Grace" ("New Britain", 1829; words by John Newton, 1779), both in the public domain; the chords are Undertone's. The
  other examples are original.

- **Melodies and motives for ch. 10–11** (`src/content/motives.ts` and the lesson examples, M8a): written for
  Undertone; the drill's melodies are generated. Lesson 11.2 quotes the eight-sixteenth motive that opens Bach's
  Invention No. 1 in C major (BWV 772, public domain), the book's own example: a sixteenth rest, then C D E F D E
  C, and its tonal inversion. Other works (and every real song) are named and linked, not quoted.

- **Fuller lessons** (0.11.2): the methods and comparisons added to ch. 9–13, 19–21, 24–26, 29 and 30 come partly from *Open
  Music Theory* 2e (CC BY-SA 4.0), reworded and credited in a footnote in each lesson. Lesson 10.5 (escape tones) plays the end of "The
  Star-Spangled Banner" (John Stafford Smith, about 1775), and 10.3 (neighbour tones) the first five notes of Beethoven's "Für
  Elise"; both are in the public domain.

- **Phrases and pop sketches for ch. 12–13** (`src/content/phrases.ts`, `src/content/popSections.ts` and the
  lesson examples, M8b): written for Undertone. Phrase openings and cadential endings, and short sections of
  chords, bass and melody, are originals; the drills combine them in random keys. The 12-bar blues and its
  variants (quick change, turnaround) follow Wikipedia's "Twelve-bar blues" (CC BY-SA, credited in the lesson);
  a chord pattern isn't anyone's melody. Songs (verse–chorus, AABA, ABAC examples) are named and linked, never
  transcribed or quoted.

- **Accompaniments and contrast for ch. 14–15** (`src/engine/texture.ts`, `src/content/textureProgressions.ts`,
  `src/exercises/contrast.ts` and the lesson examples, M8c): written for Undertone from the book's descriptions of
  each pattern (where it strikes, not its examples' notes). Progressions are common ones (I–V–vi–IV, I–vi–IV–V…),
  not songs. The son clave and tresillo follow Wikipedia's "Clave (rhythm)" and "Tresillo (rhythm)", the Alberti
  bass "Alberti bass", and the riff "Riff" (CC BY-SA, credited in the lessons). Contrast examples reuse the M8b
  original tunes. Songs are named and linked, never transcribed.

- **Forms for ch. 24–25** (`src/content/forms.ts`, `src/exercises/forms.ts` and the lesson examples, M8d): the
  binary, ternary, sonata and rondo pieces are written for Undertone from the M8b phrase library; the drills build
  more in random keys. Named works (Mozart K. 310 and K. 183, Park Op. 7, Beethoven Op. 13, Rachmaninoff Op. 3
  No. 2, all public domain) appear only as timelines of sections, bar numbers and keys, never transcribed. Their
  bar numbers come from *Open Music Theory* 2e, 3.6, 3.8 and 3.9 (CC BY-SA 4.0), credited on each timeline, and,
  for the Rachmaninoff, from the book's own figures (§24.7); each links its score on IMSLP.

- **Jazz chords for ch. 31.1–31.7** (`src/engine/jazz.ts`, `src/content/lessons/ch31/`, M9a): the chord types and
  how their symbols are written follow the book's list (§31.4), checked against its figures in
  `tests/fixtures/book/ch31.json`. The notes in examples are worked out by the engine, progressions are the common
  ones (ii–V–I and longer circles of fifths), and the wording is the app's own. No tune is quoted.
- **Jazz progressions, scales and ch. 32** (`src/exercises/jazzProgressions.ts`, `src/engine/chordScale.ts`,
  `src/engine/sonority.ts`, `src/content/lessons/ch31/`, `ch32/`, M9b): chord successions, scale formulas, the
  chord-scale table and the works named as places to listen (with bar numbers) are facts from the book's §31.8–32.4.
  The text, notated examples and drill chords are original; no work is transcribed. Wikipedia's articles on tritone
  substitution, bebop scales, parallel harmony, pandiatonicism, quartal harmony and polychords were read to check
  facts (the Petrushka chord, Slonimsky's coinage, Barry Harris's name for the scale); no text was adapted.
- **Set theory for ch. 33** (`src/engine/setTheory.ts`, `src/content/lessons/ch33/`, M9c): the method (Rahn's), the
  Forte numbers and the six forms that differ are facts from the book's §33.1–33.8; the numbers were checked against
  Wikipedia's "List of set classes", and the method against *Open Music Theory* 2e, 8.2–8.7. The text, examples and
  example sets are original. Webern's op. 5 no. 3 is named as a place to listen, not transcribed.
- **Serialism and minimalism for ch. 34–35** (`src/engine/toneRow.ts`, `src/engine/process.ts`, `src/content/lessons/ch34/`,
  `ch35/`, M9d): the methods, numbering and works named are facts from the book's §34.1–35.2, checked against *Open Music
  Theory* 2e, 9.01–9.05, and Wikipedia; no text was adapted. The course's row, the five-note series and every minimalist
  pattern are original. The rows of Schoenberg's op. 25 and Webern's opp. 21 and 24 are given only as orders of pitch
  classes, with their composers named, and no score is transcribed. Glass's and Reich's patterns are in copyright, so
  their pieces are named and not quoted.

## Attribution format (adapted passages)
Footnote on the lesson:
> Adapted from *[Title]* by [Author(s)], [URL], licensed [License]. Changes: [rewritten / condensed / examples changed].

## Keeping options open
Non-commercial (NC) sources are never adapted, only linked, so the app could be sold or monetized later
without relicensing content. Changing that requires the user's decision (log it in DECISIONS.md).
