/**
 * The course: the book's chapters, and the lessons written so far (PLAN §3 `curriculum.ts`, §8, M4).
 *
 * One lesson per book section (DECISIONS.md "M4 decisions"); a very short section folds into its
 * neighbour (1.1 Pitch goes with 1.2 Notation). A lesson's text is MDX in `lessons/chNN/<id>.mdx`
 * (`lessonContent.ts` loads it); everything else about it is here, so the course map can show every
 * lesson without loading any lesson text. Drills belong to the lesson whose sections include the drill's
 * `section`. Each lesson ends with a short try-it drill; finishing it marks the lesson done.
 */
import type { Mode } from '../exercises/framework/types';
import type { ReadingTopic } from './reading';

const BOOK = 'https://musictheory.pugetsound.edu/mt21c/';

export interface Chapter {
  number: number;
  title: string;
  bookUrl: string;
  /** The milestone that brings this chapter's lessons (PLAN §9). */
  milestone: string;
}

const chapter = (number: number, title: string, page: string, milestone: string): Chapter => ({
  number,
  title,
  bookUrl: `${BOOK}${page}.html`,
  milestone,
});

export const CHAPTERS: readonly Chapter[] = [
  chapter(1, 'Basic Concepts', 'BasicConcepts', 'M4a'),
  chapter(2, 'Major Scales and Key Signatures', 'MajorScalesAndKeySignatures', 'M4a'),
  chapter(3, 'Minor Scales and Key Signatures', 'MinorScalesAndKeySignatures', 'M4a'),
  chapter(4, 'Basics of Rhythm', 'BasicsOfRhythm', 'M5a'),
  chapter(5, 'Intervals', 'Intervals', 'M4a'),
  chapter(6, 'Triads', 'Triads', 'M4b'),
  chapter(7, 'Roman Numerals and Cadences', 'RomanNumeralsAndCadences', 'M4b'),
  chapter(8, 'Seventh Chords', 'SeventhChords', 'M4b'),
  chapter(9, 'Harmonic Progression and Harmonic Function', 'HarmonicProgression', 'M6a'),
  chapter(10, 'Non-Chord Tones', 'NonChordTones', 'M8'),
  chapter(11, 'Melodic Analysis', 'MelodicAnalysis', 'M8'),
  chapter(12, 'Form in Popular Music', 'FormInPopularMusic', 'M8'),
  chapter(13, 'Phrases in Combination', 'PhrasesInCombination', 'M8'),
  chapter(14, 'Accompanimental Textures', 'AccompanimentalTexture', 'M8'),
  chapter(15, 'Creating Contrast Between Sections', 'CreatingContrast', 'M8'),
  chapter(16, 'Figured Bass', 'FiguredBass', 'M6a'),
  chapter(17, 'Secondary Dominant Chords', 'SecondaryDominants', 'M6a'),
  chapter(18, 'Secondary Diminished Chords', 'SecondaryDiminishedChords', 'M6a'),
  chapter(19, 'Mode Mixture', 'ModeMixture', 'M6b'),
  chapter(20, 'The Neapolitan Chord', 'Neapolitan', 'M6b'),
  chapter(21, 'Augmented Sixth Chords', 'AugmentedSixthChords', 'M6b'),
  chapter(22, 'Modulation', 'Modulation', 'M6c'),
  chapter(23, 'Enharmonic Modulation', 'EnharmonicModulation', 'M6c'),
  chapter(24, 'Binary and Ternary Forms', 'BinaryAndTernaryForms', 'M8'),
  chapter(25, 'Sonata and Rondo Forms', 'SonataAndRondoForms', 'M8'),
  chapter(26, 'Voice Leading Triads', 'VoiceLeadingTriads', 'M7'),
  chapter(27, 'Voice Leading Seventh Chords', 'VoiceLeadingSeventhChords', 'M7'),
  chapter(28, 'Voice Leading With Non-Chord Tones', 'VoiceLeadingNCTs', 'M7'),
  chapter(29, 'Voice Leading Chromatic Harmonies', 'VoiceLeadingChromaticHarmonies', 'M7'),
  chapter(30, 'Introduction to Counterpoint', 'IntroductionToCounterpoint', 'M7'),
  chapter(31, 'Introduction to Jazz Theory', 'IntroductionToJazzTheory', 'M9'),
  chapter(32, 'Impressionism and Extended Tonality', 'ImpressionismAndExtendedTonality', 'M9'),
  chapter(33, 'Set Theory', 'SetTheory', 'M9'),
  chapter(34, 'Serialism', 'Serialism', 'M9'),
  chapter(35, 'Minimalism', 'Minimalism', 'M9'),
];

export interface BookSection {
  /** e.g. "1.2". */
  number: string;
  title: string;
  url: string;
}

export interface TryIt {
  drill: string;
  mode: Mode;
  tier: number;
  questions: number;
}

export interface Lesson {
  /** URL slug, unique: /course/<id>. Also the MDX file name. */
  id: string;
  chapter: number;
  title: string;
  /** One line for the course map. */
  summary: string;
  /** The book sections it covers (usually one). */
  sections: BookSection[];
  reading: ReadingTopic;
  tryIt: TryIt;
}

const section = (number: string, title: string, page: string): BookSection => ({
  number,
  title,
  url: `${BOOK}${page}.html`,
});

const TRY_LENGTH = 5;
const tryIt = (drill: string, mode: Mode, tier = 0): TryIt => ({
  drill,
  mode,
  tier,
  questions: TRY_LENGTH,
});

export const LESSONS: readonly Lesson[] = [
  // Chapter 1
  {
    id: 'pitch-and-the-staff',
    chapter: 1,
    title: 'Pitch and the staff',
    summary: 'Note names, the keyboard, the staff and the four clefs.',
    sections: [section('1.1', 'Pitch', 'Pitch'), section('1.2', 'Notation', 'Notation')],
    reading: 'notation',
    tryIt: tryIt('notes.treble', 'read'),
  },
  {
    id: 'octave-registers',
    chapter: 1,
    title: 'Octave registers',
    summary: 'Which C is which: C4, middle C, and naming notes by octave.',
    sections: [section('1.3', 'Octave Registers', 'OctaveRegisters')],
    reading: 'registers',
    tryIt: tryIt('notes.registers', 'read'),
  },
  {
    id: 'accidentals',
    chapter: 1,
    title: 'Accidentals',
    summary: 'Sharps, flats, naturals and doubles, and how long an accidental lasts.',
    sections: [section('1.4', 'Accidentals', 'Accidentals')],
    reading: 'accidentals',
    tryIt: tryIt('notes.accidentals', 'read'),
  },
  {
    id: 'enharmonic-notes',
    chapter: 1,
    title: 'Enharmonic notes',
    summary: 'One key, several names: F♯ and G♭, E♯ and F, and why spelling matters.',
    sections: [section('1.5', 'Enharmonic Notes', 'EnharmonicNotes')],
    reading: 'enharmonics',
    tryIt: tryIt('notes.accidentals', 'play', 1),
  },
  // Chapter 2
  {
    id: 'half-and-whole-steps',
    chapter: 2,
    title: 'Half steps and whole steps',
    summary: 'The two smallest distances in Western music, on the keyboard and the staff.',
    sections: [section('2.1', 'Half Steps and Whole Steps', 'HalfStepsAndWholeSteps')],
    reading: 'steps',
    tryIt: tryIt('intervals.seconds-thirds', 'hear'),
  },
  {
    id: 'the-major-scale',
    chapter: 2,
    title: 'The major scale',
    summary: 'W W H W W W H: building a major scale on any note.',
    sections: [section('2.2', 'The Major Scale', 'TheMajorScale')],
    reading: 'majorScale',
    tryIt: tryIt('scales.major', 'write'),
  },
  {
    id: 'major-key-signatures',
    chapter: 2,
    title: 'Major key signatures',
    summary: 'The order of sharps and flats, and naming a key from its signature at a glance.',
    sections: [section('2.3', 'Major Key Signatures', 'MajorKeySignatures')],
    reading: 'majorKeys',
    tryIt: tryIt('key-signatures.major', 'read'),
  },
  // Chapter 3
  {
    id: 'minor-scales',
    chapter: 3,
    title: 'Minor scales',
    summary: 'Natural, harmonic and melodic minor, and why there are three.',
    sections: [section('3.1', 'Minor Scales', 'MinorScales')],
    reading: 'minorScales',
    tryIt: tryIt('scales.minor', 'read'),
  },
  {
    id: 'minor-key-signatures',
    chapter: 3,
    title: 'Minor key signatures',
    summary: 'Relative and parallel keys, and finding the minor key a signature stands for.',
    sections: [section('3.2', 'Minor Key Signatures', 'MinorKeySignatures')],
    reading: 'minorKeys',
    tryIt: tryIt('key-signatures.minor', 'read'),
  },
  {
    id: 'scale-degree-names',
    chapter: 3,
    title: 'Scale-degree names',
    summary: 'Tonic, supertonic, mediant… what each degree is called, and why.',
    sections: [section('3.3', 'Scale Degree Names', 'ScaleDegreeNames')],
    reading: 'degreeNames',
    tryIt: tryIt('scale-degrees.names', 'read'),
  },
  // Chapter 4
  {
    id: 'time-signatures',
    chapter: 4,
    title: 'Time signatures',
    summary: 'Beats and bars: what the two numbers of a time signature say.',
    sections: [section('4.1', 'Time Signature', 'TimeSignature')],
    reading: 'timeSignatures',
    tryIt: tryIt('rhythm.beats', 'read'),
  },
  {
    id: 'note-values',
    chapter: 4,
    title: 'Note and rest values',
    summary: 'Whole, half, quarter, eighth, 16th: each half the last, with a rest for each.',
    sections: [section('4.2', 'Durational Symbols', 'DurationalSymbols')],
    reading: 'noteValues',
    tryIt: tryIt('rhythm.hearing', 'hear'),
  },
  {
    id: 'dots-and-ties',
    chapter: 4,
    title: 'Dots and ties',
    summary: 'Lengths no single note has: tying notes together, and what a dot adds.',
    sections: [section('4.3', 'Dots and Ties', 'DotsAndTies')],
    reading: 'dotsTies',
    tryIt: tryIt('rhythm.ties-dots', 'read', 1),
  },
  {
    id: 'meter',
    chapter: 4,
    title: 'Meter',
    summary: 'Simple or compound, duple, triple or quadruple: how beats are grouped and divided.',
    sections: [section('4.4', 'Meter', 'meter')],
    reading: 'meter',
    tryIt: tryIt('rhythm.meter', 'read', 1),
  },
  {
    id: 'tuplets',
    chapter: 4,
    title: 'Tuplets',
    summary: 'Triplets, duplets and quadruplets: borrowing the other kind of division.',
    sections: [section('4.5', 'Tuplets', 'Tuplets')],
    reading: 'tuplets',
    tryIt: tryIt('rhythm.tuplets', 'read'),
  },
  {
    id: 'writing-rhythms-clearly',
    chapter: 4,
    title: 'Writing rhythms clearly',
    summary: 'Beam by the beat, keep the middle of the bar visible, and make every bar add up.',
    sections: [section('4.6', 'Common Rhythmic Notation Errors', 'CommonRhythmicNotationErrors')],
    reading: 'rhythmNotation',
    tryIt: tryIt('rhythm.notation-errors', 'read'),
  },
  // Chapter 5
  {
    id: 'introduction-to-intervals',
    chapter: 5,
    title: 'Introduction to intervals',
    summary: 'An interval’s size (by letter names) and quality (perfect, major, minor).',
    sections: [section('5.1', 'Introduction to Intervals', 'IntervalsIntroduction')],
    reading: 'intervals',
    tryIt: tryIt('intervals.seconds-thirds', 'read'),
  },
  {
    id: 'identifying-intervals',
    chapter: 5,
    title: 'Identifying intervals',
    summary: 'Naming perfect, major and minor intervals with the major-scale method.',
    sections: [
      section(
        '5.2',
        'How to Identify Perfect, Major, and Minor Intervals',
        'HowToIdentifyIntervals',
      ),
    ],
    reading: 'intervals',
    tryIt: tryIt('intervals.perfect', 'read'),
  },
  {
    id: 'writing-intervals',
    chapter: 5,
    title: 'Writing intervals',
    summary: 'Count the letters first, then fix the quality with an accidental.',
    sections: [
      section('5.3', 'How to Write Perfect, Major, and Minor Intervals', 'HowToWriteIntervals'),
    ],
    reading: 'intervals',
    tryIt: tryIt('intervals.seconds-thirds', 'write'),
  },
  {
    id: 'interval-inversion',
    chapter: 5,
    title: 'Inverting intervals',
    summary:
      'Flip an interval: the numbers add to 9 and major ↔ minor. A shortcut for big intervals.',
    sections: [section('5.4', 'Inversion of Intervals Explained', 'InversionOfIntervals')],
    reading: 'intervals',
    tryIt: tryIt('intervals.sixths-sevenths', 'read'),
  },
  {
    id: 'augmented-and-diminished-intervals',
    chapter: 5,
    title: 'Augmented and diminished intervals',
    summary: 'One half step beyond perfect, major or minor, and the tritone.',
    sections: [
      section('5.5', 'Augmented and Diminished Intervals', 'AugmentedAndDiminishedIntervals'),
    ],
    reading: 'intervals',
    tryIt: tryIt('intervals.augmented-diminished', 'read'),
  },
  // Chapter 6
  {
    id: 'introduction-to-triads',
    chapter: 6,
    title: 'Introduction to triads',
    summary: 'Three notes in stacked 3rds: major, minor, diminished and augmented.',
    sections: [section('6.1', 'Introduction to Triads', 'TriadsIntroduction')],
    reading: 'triads',
    tryIt: tryIt('triads.quality', 'read', 1),
  },
  {
    id: 'lead-sheet-symbols',
    chapter: 6,
    title: 'Lead-sheet symbols',
    summary: 'Chord symbols as in pop and jazz: D, Dm, D°, D+.',
    sections: [section('6.2', 'Lead-Sheet Symbols', 'LeadSheetSymbols')],
    reading: 'chordSymbols',
    tryIt: tryIt('triads.symbols', 'read'),
  },
  {
    id: 'inverted-triads',
    chapter: 6,
    title: 'Inverted triads',
    summary: 'Root and bass: root position, first and second inversion, and slash chords.',
    sections: [section('6.3', 'Inverted Triads', 'InvertedTriads')],
    reading: 'inversions',
    tryIt: tryIt('triads.inversions', 'read'),
  },
  {
    id: 'analyzing-chords',
    chapter: 6,
    title: 'Analyzing chords',
    summary: 'Naming a chord from spread-out, doubled notes: root, quality, bass.',
    sections: [section('6.4', 'Analyzing Chords', 'AnalyzingChords')],
    reading: 'triads',
    tryIt: tryIt('triads.symbols', 'read', 1),
  },
  {
    id: 'sus-chords',
    chapter: 6,
    title: 'Sus chords',
    summary: 'The 3rd replaced by a 2nd or a 4th: sus2 and sus4.',
    sections: [section('6.5', 'Simple "Sus" Chords', 'SimpleSusChords')],
    reading: 'sus',
    tryIt: tryIt('triads.sus', 'read'),
  },
  // Chapter 7
  {
    id: 'roman-numerals',
    chapter: 7,
    title: 'Roman numeral chord symbols',
    summary: 'Naming chords by scale degree: case shows quality, so patterns carry across keys.',
    sections: [section('7.1', 'Roman Numeral Chord Symbols', 'RomanNumeralChordSymbols')],
    reading: 'romanNumerals',
    tryIt: tryIt('roman.triads', 'read'),
  },
  {
    id: 'diatonic-chords-in-major',
    chapter: 7,
    title: 'Diatonic chords in major',
    summary: 'The seven triads of a major key: I ii iii IV V vi vii°.',
    sections: [section('7.2', 'Diatonic Chords in Major', 'DiatonicChordsInMajor')],
    reading: 'romanNumerals',
    tryIt: tryIt('roman.triads', 'write'),
  },
  {
    id: 'diatonic-chords-in-minor',
    chapter: 7,
    title: 'Diatonic chords in minor',
    summary: 'Which minor form each chord comes from: i ii° III iv V VI vii° (and VII).',
    sections: [section('7.3', 'Diatonic Chords in Minor', 'DiatonicChordsInMinor')],
    reading: 'romanNumerals',
    tryIt: tryIt('roman.triads', 'read', 2),
  },
  {
    id: 'cadences',
    chapter: 7,
    title: 'Cadences',
    summary: 'How phrases end: authentic, half, plagal and deceptive.',
    sections: [section('7.4', 'Cadences', 'cadences')],
    reading: 'cadences',
    tryIt: tryIt('cadences', 'hear', 1),
  },
  // Chapter 8
  {
    id: 'introduction-to-seventh-chords',
    chapter: 8,
    title: 'Introduction to seventh chords',
    summary: 'A triad plus a 7th: the five qualities, their symbols and inversions.',
    sections: [section('8.1', 'Introduction to Seventh Chords', 'SeventhChordsIntroduction')],
    reading: 'sevenths',
    tryIt: tryIt('sevenths.quality', 'read', 1),
  },
  {
    id: 'iv-over-5',
    chapter: 8,
    title: 'The IV/5 "sus" chord',
    summary: 'IV over 5̂ in the bass: a softer stand-in for V7.',
    sections: [section('8.2', 'The IV/5 "sus" chord', 'IVover5SusChord')],
    reading: 'sus',
    tryIt: tryIt('sevenths.quality', 'hear'),
  },
  {
    id: 'diatonic-seventh-chords',
    chapter: 8,
    title: 'Roman numerals of seventh chords',
    summary: 'The seventh chords of a key and how their numerals show quality.',
    sections: [
      section(
        '8.3',
        'Roman Numerals of Diatonic Seventh Chords',
        'RomanNumeralsOfDiatonicSeventhChords',
      ),
    ],
    reading: 'romanSevenths',
    tryIt: tryIt('roman.sevenths', 'read'),
  },
  // Chapter 9
  {
    id: 'circle-of-fifths-progression',
    chapter: 9,
    title: 'The circle-of-fifths progression',
    summary: 'Roots falling by fifths through every chord of the key, and how fast chords change.',
    sections: [
      section('9.1', 'The Circle of Fifths Progression', 'CircleOfFifths'),
      section('9.2', 'Harmonic Rhythm', 'HarmonicRhythm'),
    ],
    reading: 'circleProgression',
    tryIt: tryIt('progression.complete', 'read'),
  },
  {
    id: 'shorter-circle-progressions',
    chapter: 9,
    title: 'ii–V–I and its relatives',
    summary: 'The last links of the circle: ii–V–I, vi–ii–V–I, I–vi–ii–V and iii–vi–ii–V.',
    sections: [
      section(
        '9.3',
        'Shorter Progressions from the Circle of Fifths',
        'ShorterProgressionsFromTheCircleOfFifths',
      ),
    ],
    reading: 'circleProgression',
    tryIt: tryIt('progression.hearing', 'hear'),
  },
  {
    id: 'harmonic-function',
    chapter: 9,
    title: 'Harmonic function',
    summary:
      'Tonic, tonic prolongation, pre-dominant and dominant, and the flowchart between them.',
    sections: [section('9.4', 'Harmonic Function', 'HarmonicFunction')],
    reading: 'harmonicFunction',
    tryIt: tryIt('progression.function', 'read'),
  },
  {
    id: 'sequences-and-exceptions',
    chapter: 9,
    title: 'Exceptions created by sequences',
    summary: 'A repeating pattern can take chords where the flowchart would not.',
    sections: [
      section('9.5', 'Exceptions Created by Harmonic Sequences', 'ExceptionsCreatedBySequences'),
    ],
    reading: 'circleProgression',
    tryIt: tryIt('progression.complete', 'read', 1),
  },
  {
    id: 'subtonic-in-pop',
    chapter: 9,
    title: 'The subtonic ♭VII in popular music',
    summary: 'A major chord on the lowered 7th: a stand-in for dominant and pre-dominant chords.',
    sections: [section('9.6', 'The Subtonic VII Chord in Popular Music', 'SubtonicVIIinPopMusic')],
    reading: 'popProgressions',
    tryIt: tryIt('progression.hearing', 'hear', 2),
  },
  {
    id: 'best-seller-progression',
    chapter: 9,
    title: 'The best-seller progression',
    summary: 'I–V–vi–IV, its rotations, and how it reads in minor.',
    sections: [section('9.7', 'The Best-Seller Progression', 'BestsellerProgression')],
    reading: 'popProgressions',
    tryIt: tryIt('progression.hearing', 'hear', 2),
  },
  {
    id: 'i-vii-vi-vii',
    chapter: 9,
    title: 'The i–VII–VI–VII progression',
    summary: 'A minor-key loop that steps down and back up without a leading tone.',
    sections: [section('9.8', 'The i–VII–VI–VII Progression', 'i-VII-VI-VII')],
    reading: 'popProgressions',
    tryIt: tryIt('progression.hearing', 'hear', 3),
  },
  // Chapter 10
  {
    id: 'non-chord-tones',
    chapter: 10,
    title: 'Non-chord tones',
    summary:
      'Chord tones and the notes between them: the nine types, by how each is reached and left.',
    sections: [section('10.1', 'Introduction to Non-Chord Tones', 'NonChordTonesIntroduction')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read'),
  },
  {
    id: 'passing-tones',
    chapter: 10,
    title: 'Passing tones',
    summary:
      'Filling a gap by step: unaccented and accented, diatonic and chromatic, two in a row.',
    sections: [section('10.2', 'Passing Tones', 'PassingTones')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read'),
  },
  {
    id: 'neighbour-tones',
    chapter: 10,
    title: 'Neighbour tones',
    summary: 'A step away and back: upper and lower, diatonic and chromatic.',
    sections: [section('10.3', 'Neighbor Tones', 'NeighborTones')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'write'),
  },
  {
    id: 'appoggiaturas',
    chapter: 10,
    title: 'Appoggiaturas',
    summary: 'A leap to an accented dissonance, then a step to the chord tone.',
    sections: [section('10.4', 'Appoggiatura', 'Appoggiatura')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read', 1),
  },
  {
    id: 'escape-tones',
    chapter: 10,
    title: 'Escape tones',
    summary: 'A step to the dissonance, then a leap the other way.',
    sections: [section('10.5', 'Escape Tone', 'EscapeTone')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'write', 1),
  },
  {
    id: 'double-neighbours',
    chapter: 10,
    title: 'Double neighbours',
    summary: 'Both neighbours, one on each side, before coming back.',
    sections: [section('10.6', 'Double Neighbor', 'DoubleNeighbor')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read', 2),
  },
  {
    id: 'anticipations',
    chapter: 10,
    title: 'Anticipations',
    summary: 'A note of the next chord, sounded early.',
    sections: [section('10.7', 'Anticipation', 'Anticipation')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'hear', 2),
  },
  {
    id: 'pedal-points',
    chapter: 10,
    title: 'Pedal points',
    summary: 'A note held while the chords move around it.',
    sections: [section('10.8', 'Pedal Point', 'PedalPoint')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read', 3),
  },
  {
    id: 'suspensions',
    chapter: 10,
    title: 'Suspensions',
    summary: 'Preparation, suspension, resolution down; 4–3, 7–6, 9–8 and 2–3.',
    sections: [section('10.9', 'Suspension', 'Suspension')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'write', 3),
  },
  {
    id: 'retardations',
    chapter: 10,
    title: 'Retardations',
    summary: 'Held over, then resolved up.',
    sections: [section('10.10', 'Retardation', 'Retardation')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'hear', 3),
  },
  {
    id: 'incomplete-neighbours',
    chapter: 10,
    title: 'Incomplete neighbours',
    summary: 'The leftover shape: a leap in, a step out, off the beat.',
    sections: [section('10.11', 'Incomplete Neighbor', 'IncompleteNeighbor')],
    reading: 'nonChordTones',
    tryIt: tryIt('nct.melody', 'read', 4),
  },
  // Chapter 11
  {
    id: 'motives',
    chapter: 11,
    title: 'Motives',
    summary: 'The smallest recognisable idea, and how analysts label it.',
    sections: [section('11.1', 'Motive', 'MotiveSection')],
    reading: 'motives',
    tryIt: tryIt('motive.alterations', 'read'),
  },
  {
    id: 'melodic-alteration',
    chapter: 11,
    title: 'Melodic alteration',
    summary:
      'Inversion, retrograde, augmentation, diminution, and changes of interval, rhythm, ornament and length.',
    sections: [section('11.2', 'Melodic Alteration', 'MelodicAlteration')],
    reading: 'motives',
    tryIt: tryIt('motive.alterations', 'read', 1),
  },
  {
    id: 'fragments',
    chapter: 11,
    title: 'Fragments',
    summary: 'Pieces of a compound motive, used on their own.',
    sections: [section('11.3', 'Fragment', 'FragmentSection')],
    reading: 'motives',
    tryIt: tryIt('motive.alterations', 'write'),
  },
  {
    id: 'phrases',
    chapter: 11,
    title: 'Phrases',
    summary: 'A complete thought, ending with a cadence; how long phrases are.',
    sections: [section('11.4', 'Phrase', 'PhraseSection')],
    reading: 'phrases',
    tryIt: tryIt('motive.alterations', 'hear'),
  },
  {
    id: 'subphrases',
    chapter: 11,
    title: 'Subphrases',
    summary: 'Between motive and phrase: two-bar halves, labelled a, a′, b.',
    sections: [section('11.5', 'Subphrase', 'subphrase')],
    reading: 'phrases',
    tryIt: tryIt('motive.alterations', 'read', 2),
  },
  // Chapter 12
  {
    id: 'verse-chorus-form',
    chapter: 12,
    title: 'Verse–chorus form',
    summary:
      'Verses tell the story, the chorus comes back; simple and contrasting, with pre- and post-choruses.',
    sections: [section('12.1', 'Verse-Chorus Form', 'VerseChorusForm')],
    reading: 'popForm',
    tryIt: tryIt('form.pop', 'read', 1),
  },
  {
    id: 'aaba-form',
    chapter: 12,
    title: 'AABA form',
    summary: 'The 32-bar song form: a tune three times around a contrasting bridge.',
    sections: [section('12.2', 'AABA Form', 'AABAForm')],
    reading: 'popForm',
    tryIt: tryIt('form.pop', 'read'),
  },
  {
    id: 'abac-form',
    chapter: 12,
    title: 'ABAC form',
    summary: 'The other 32-bar form: the opening comes back halfway, then a new ending.',
    sections: [section('12.3', 'ABAC Form', 'ABACForm')],
    reading: 'popForm',
    tryIt: tryIt('form.pop', 'hear'),
  },
  {
    id: 'twelve-bar-blues',
    chapter: 12,
    title: 'The 12-bar blues',
    summary: 'I, IV and V over twelve bars, its usual variants, and the AAB of its words.',
    sections: [section('12.4', 'The 12-Bar Blues', 'TwelveBarBlues')],
    reading: 'blues',
    tryIt: tryIt('form.pop', 'hear'),
  },
  {
    id: 'open-and-closed-sections',
    chapter: 12,
    title: 'Open and closed sections',
    summary: 'Ending on I, or leaning on into the next section.',
    sections: [
      section('12.5', 'Harmonically Closed and Open Sections', 'HarmonicallyClosedAndOpenSections'),
    ],
    reading: 'popForm',
    tryIt: tryIt('form.pop', 'read', 2),
  },
  // Chapter 13
  {
    id: 'perfect-authentic-cadences',
    chapter: 13,
    title: 'The perfect authentic cadence',
    summary: 'V–I, both in root position, the tonic on top; anything less is imperfect.',
    sections: [section('13.1', 'The Perfect Authentic Cadence', 'PerfectAuthenticCadence')],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'read'),
  },
  {
    id: 'sentences',
    chapter: 13,
    title: 'The sentence',
    summary: 'An idea, again, then a drive to the cadence.',
    sections: [section('13.2', 'The Sentence', 'SentenceStructure')],
    reading: 'sentences',
    tryIt: tryIt('phrase.forms', 'hear'),
  },
  {
    id: 'periods',
    chapter: 13,
    title: 'The period',
    summary: 'A question and its answer: antecedent and consequent, parallel or contrasting.',
    sections: [section('13.3', 'The Period', 'PeriodForm')],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'read', 1),
  },
  {
    id: 'asymmetrical-periods',
    chapter: 13,
    title: 'The asymmetrical period',
    summary: 'Three phrases, one answering two, or two answering one.',
    sections: [section('13.4', 'The Asymmetrical Period', 'AsymmetricalPeriod')],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'read', 3),
  },
  {
    id: 'double-periods',
    chapter: 13,
    title: 'The double period',
    summary: 'Four phrases as two pairs, the second answering the first; and the repeated period.',
    sections: [section('13.5', 'The Double Period', 'DoublePeriodForm')],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'hear', 3),
  },
  {
    id: 'phrase-groups-and-chains',
    chapter: 13,
    title: 'Phrase groups and phrase chains',
    summary: 'Phrases that belong together but end open, on a half cadence.',
    sections: [section('13.6', 'Phrase Groups and Phrase Chains', 'PhraseGroupsAndPhraseChains')],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'read', 2),
  },
  {
    id: 'elision',
    chapter: 13,
    title: 'Elision, and the forms side by side',
    summary:
      'One bar both ending a phrase and starting the next; then every combination in one table.',
    sections: [
      section('13.7', 'The Elision', 'Elision'),
      section('13.8', 'Summary of Phrases in Combination', 'SummaryOfPhrasesInCombination'),
    ],
    reading: 'periods',
    tryIt: tryIt('phrase.forms', 'hear', 2),
  },
  // Chapter 14
  {
    id: 'texture',
    chapter: 14,
    title: 'Texture',
    summary:
      'How many parts sound at once, and how busy they are: the vertical and the horizontal.',
    sections: [section('14.1', 'Texture', 'Texture')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'read'),
  },
  {
    id: 'chorale-texture',
    chapter: 14,
    title: 'Chorale texture',
    summary: 'A chord for every melody note: all the parts in one rhythm.',
    sections: [section('14.2', 'Chorale Texture', 'ChoraleTexture')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'hear'),
  },
  {
    id: 'arpeggiated-accompaniments',
    chapter: 14,
    title: 'Arpeggios and the Alberti bass',
    summary: 'Chords broken into one line: rising and falling, or low, high, middle, high.',
    sections: [section('14.3', 'Arpeggiated Accompaniments', 'ArpeggiatedAccompaniments')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'read'),
  },
  {
    id: 'block-chord-accompaniments',
    chapter: 14,
    title: 'Block-chord rhythms',
    summary: 'The “1 (2) &” and “Barbara Ann” rhythms, and chords repeated in eighths or quarters.',
    sections: [section('14.4', 'Block Chord Accompaniments', 'BlockChordAccompaniments')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'read', 1),
  },
  {
    id: 'afterbeats-and-offbeats',
    chapter: 14,
    title: 'Afterbeats and offbeats',
    summary: 'Chords after the bass note, or only between the beats: polka and reggae.',
    sections: [section('14.5', 'Afterbeats and Offbeats', 'AfterbeatsOffbeats')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'hear', 1),
  },
  {
    id: 'the-son-clave',
    chapter: 14,
    title: 'The 3–2 son clave and 3+3+2',
    summary: 'Three strokes and two; then 3+3+2 and the other groupings of threes and twos.',
    sections: [section('14.6', 'The 3–2 Son Clave', 'ThreeTwoClave')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'read', 2),
  },
  {
    id: 'distinctive-bass-lines',
    chapter: 14,
    title: 'Riffs and distinctive bass lines',
    summary: 'A short pattern, repeated, that a song is known by.',
    sections: [section('14.7', 'Distinctive Bass Lines', 'DistinctiveBassLines')],
    reading: 'texture',
    tryIt: tryIt('texture.accompaniment', 'hear', 2),
  },
  // Chapter 15
  {
    id: 'elements-of-music',
    chapter: 15,
    title: 'The elements of music',
    summary:
      'Melody, harmony, rhythm, timbre, texture, articulation, dynamics, register: what can change.',
    sections: [section('15.1', 'The Elements of Music', 'The-Elements-of-Music')],
    reading: 'contrast',
    tryIt: tryIt('contrast.sections', 'hear'),
  },
  {
    id: 'contrast-in-a-rondo',
    chapter: 15,
    title: 'Contrast in a rondo',
    summary: 'How a refrain and its episodes differ, as in Mozart’s Eine kleine Nachtmusik.',
    sections: [section('15.2', 'Mozart, Eine kleine Nachtmusik, K. 525, II.', 'Eine-kleine-ii')],
    reading: 'contrast',
    tryIt: tryIt('contrast.sections', 'hear', 1),
  },
  {
    id: 'contrast-in-a-pop-song',
    chapter: 15,
    title: 'Contrast in a pop song',
    summary: 'The same four chords all the way through, and still every section sounds new.',
    sections: [section('15.3', '“Rude” by MAGIC!', 'CreatingContrast-5')],
    reading: 'contrast',
    tryIt: tryIt('contrast.sections', 'hear', 2),
  },
  // Chapter 16
  {
    id: 'figured-bass-symbols',
    chapter: 16,
    title: 'Figured bass and inversion symbols',
    summary: 'A Baroque shorthand that became the way we write inversions: 6, 6/4, 6/5, 4/3, 4/2.',
    sections: [
      section('16.1', 'Historical Context', 'FiguredBassHistoricalContext'),
      section('16.2', 'Figured Bass Inversion Symbols', 'FiguredBassInversionSymbols'),
    ],
    reading: 'figuredBass',
    tryIt: tryIt('figures.read', 'read'),
  },
  {
    id: 'cadential-six-four',
    chapter: 16,
    title: 'The cadential six-four',
    summary: 'I⁶₄ before V: tonic notes that belong to the dominant.',
    sections: [section('16.3', 'The Cadential Six-Four Chord', 'TheCadentialSixFourChord')],
    reading: 'sixFour',
    tryIt: tryIt('figures.six-four', 'read'),
  },
  {
    id: 'other-six-fours',
    chapter: 16,
    title: 'Other six-four chords',
    summary:
      'Passing, pedal and arpeggiated six-fours: the other places a second inversion turns up.',
    sections: [
      section('16.4', 'Other Occurrences of Six-Four Chords', 'OtherOccurrencesofSixFourChords'),
    ],
    reading: 'sixFour',
    tryIt: tryIt('figures.six-four', 'hear', 1),
  },
  {
    id: 'figured-bass-accidentals',
    chapter: 16,
    title: 'Accidentals in figured bass',
    summary: 'The full figure table, and how sharps, flats and naturals change a note.',
    sections: [section('16.5', 'Additional Information', 'FiguredBassAdditionalInformation')],
    reading: 'figuredBass',
    tryIt: tryIt('figures.realize', 'write'),
  },
  // Chapter 17
  {
    id: 'tonicization',
    chapter: 17,
    title: 'Secondary dominants and tonicization',
    summary: 'Borrowing the dominant of another chord: V/V, V7/ii and the slash in the numeral.',
    sections: [
      section('17.1', 'Examples with Secondary Dominants', 'ExamplesWithSecondaryDominants'),
      section('17.2', 'Tonicization', 'Tonicization'),
    ],
    reading: 'secondaryDominants',
    tryIt: tryIt('secondary.dominants', 'hear'),
  },
  {
    id: 'secondary-dominants-in-major-and-minor',
    chapter: 17,
    title: 'Secondary dominants in major and minor',
    summary: 'Which chords can be tonicized in each mode, and the chords with two names.',
    sections: [
      section(
        '17.3',
        'Secondary Dominants in Major and Minor',
        'SecondaryDominantsInMajorAndMinor',
      ),
    ],
    reading: 'secondaryDominants',
    tryIt: tryIt('secondary.dominants', 'read', 1),
  },
  {
    id: 'analyzing-secondary-dominants',
    chapter: 17,
    title: 'Analyzing secondary dominants',
    summary: 'Is it major or a dominant seventh? Then look a fifth below its root.',
    sections: [section('17.4', 'Analyzing Secondary Dominants', 'AnalyzingSecondaryDominants')],
    reading: 'secondaryDominants',
    tryIt: tryIt('secondary.dominants', 'read', 2),
  },
  {
    id: 'writing-secondary-dominants',
    chapter: 17,
    title: 'Writing secondary dominants',
    summary: 'Find the target, go up a fifth, build a dominant seventh, invert.',
    sections: [section('17.5', 'Writing Secondary Dominants', 'WritingSecondaryDominants')],
    reading: 'secondaryDominants',
    tryIt: tryIt('secondary.dominants', 'write', 1),
  },
  {
    id: 'irregular-resolutions',
    chapter: 17,
    title: 'Irregular resolutions',
    summary: 'When a secondary dominant goes somewhere other than its target.',
    sections: [
      section(
        '17.6',
        'Irregular Resolutions of Secondary Chords',
        'IrregularResoltionsOfSecondaryDominants',
      ),
    ],
    reading: 'secondaryDominants',
    tryIt: tryIt('secondary.dominants', 'hear', 1),
  },
  // Chapter 18
  {
    id: 'secondary-diminished-chords',
    chapter: 18,
    title: 'Secondary leading-tone chords',
    summary: 'vii°/x, vii°7/x and viiø7/x: diminished chords that point at a target.',
    sections: [section('18.1', 'Secondary Diminished Chords', 'SecondaryDiminishedChordSection')],
    reading: 'secondaryDiminished',
    tryIt: tryIt('secondary.leading-tone', 'read'),
  },
  {
    id: 'secondary-diminished-in-major-and-minor',
    chapter: 18,
    title: 'Secondary leading-tone chords in major and minor',
    summary: 'Fully diminished for any target, half-diminished for major ones, and look-alikes.',
    sections: [
      section(
        '18.2',
        'Secondary Diminished Chords in Major and Minor',
        'SecondaryDiminishedChordsInMajorAndMinor',
      ),
    ],
    reading: 'secondaryDiminished',
    tryIt: tryIt('secondary.leading-tone', 'read', 1),
  },
  {
    id: 'analyzing-secondary-diminished',
    chapter: 18,
    title: 'Analyzing secondary leading-tone chords',
    summary: 'A diminished chord? Look a half step above its root for the target.',
    sections: [
      section(
        '18.3',
        'Analyzing Secondary Diminished Chords',
        'AnalyzingSecondaryDiminishedChords',
      ),
    ],
    reading: 'secondaryDiminished',
    tryIt: tryIt('secondary.leading-tone', 'read', 2),
  },
  {
    id: 'writing-secondary-diminished',
    chapter: 18,
    title: 'Writing secondary leading-tone chords',
    summary: 'A half step below the target, build a diminished seventh, invert.',
    sections: [
      section('18.4', 'Writing Secondary Diminished Chords', 'WritingSecondaryDiminishedChords'),
    ],
    reading: 'secondaryDiminished',
    tryIt: tryIt('secondary.leading-tone', 'write'),
  }, // Chapter 19
  {
    id: 'mode-mixture',
    chapter: 19,
    title: 'Mode mixture',
    summary: 'Borrowing notes and chords from the parallel minor key.',
    sections: [section('19.1', 'Mode Mixture', 'ModeMixtureSection')],
    reading: 'mixture',
    tryIt: tryIt('mixture.borrowed', 'hear'),
  },
  {
    id: 'harmonizing-borrowed-degrees',
    chapter: 19,
    title: 'Harmonizing borrowed scale degrees',
    summary: '♭3̂, ♭6̂ and ♭7̂ in a major key, and the chords that hold them.',
    sections: [
      section(
        '19.2',
        'Harmonization of Borrowed Scale Degrees',
        'HarmonizationOfBorrowedScaleDegrees',
      ),
    ],
    reading: 'mixture',
    tryIt: tryIt('mixture.borrowed', 'read', 1),
  },
  {
    id: 'analyzing-and-writing-borrowed-chords',
    chapter: 19,
    title: 'Analyzing and writing borrowed chords',
    summary: 'Name a borrowed chord as it would be in minor, with a ♭ where the root is lowered.',
    sections: [
      section('19.3', 'Analyzing and Writing Borrowed Chords', 'AnalyzingAndWritingBorrowedChords'),
    ],
    reading: 'mixture',
    tryIt: tryIt('mixture.borrowed', 'write'),
  },
  {
    id: 'deceptive-cadence-with-flat-six',
    chapter: 19,
    title: 'The deceptive cadence with ♭VI',
    summary: 'V to ♭VI: a darker surprise than V to vi.',
    sections: [section('19.4', 'The Deceptive Cadence with ♭VI', 'TheDeceptiveCadenceWithFlatSix')],
    reading: 'mixture',
    tryIt: tryIt('mixture.borrowed', 'hear', 2),
  },
  {
    id: 'picardy-third',
    chapter: 19,
    title: 'The Picardy third',
    summary: 'A minor-key piece that ends on a major tonic.',
    sections: [section('19.5', 'The Picardy 3rd', 'Picardy3rd')],
    reading: 'mixture',
    tryIt: tryIt('mixture.picardy', 'hear'),
  },
  // Chapter 20
  {
    id: 'neapolitan-chord',
    chapter: 20,
    title: 'The Neapolitan chord',
    summary: '♭II⁶: a major triad on ♭2̂, a pre-dominant with a bite.',
    sections: [section('20.1', 'The Neapolitan Chord', 'NeapolitanIntroduction')],
    reading: 'neapolitan',
    tryIt: tryIt('neapolitan', 'read'),
  },
  {
    id: 'neapolitan-examples',
    chapter: 20,
    title: 'The Neapolitan in music',
    summary: 'How the Neapolitan is approached, voiced and resolved in pieces.',
    sections: [section('20.2', 'Examples of the Neapolitan Chord', 'ExamplesOfTheNeapolitanChord')],
    reading: 'neapolitan',
    tryIt: tryIt('neapolitan', 'hear'),
  },
  // Chapter 21
  {
    id: 'augmented-sixth-chords',
    chapter: 21,
    title: 'Augmented sixth chords',
    summary: '♭6̂ and ♯4̂ open out to 5̂: the Italian, French and German sixths.',
    sections: [
      section('21.1', 'Augmented Sixth Chords', 'AugmentedSixthIntroduction'),
      section('21.2', 'Types of Augmented Sixth Chords', 'TypesOfAugmentedSixthChords'),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('augmented-sixths', 'read'),
  },
  {
    id: 'analyzing-augmented-sixth-chords',
    chapter: 21,
    title: 'Analyzing augmented sixth chords',
    summary: 'Find the augmented 6th, then the note that names the kind.',
    sections: [
      section('21.3', 'Analyzing Augmented Sixth Chords', 'AnalyzingAugmentedSixthChords'),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('augmented-sixths', 'read', 1),
  },
  {
    id: 'lead-sheet-augmented-sixths',
    chapter: 21,
    title: 'Augmented sixths in lead-sheet symbols',
    summary: 'Why a German sixth in C is written A♭7.',
    sections: [
      section(
        '21.4',
        'Lead-Sheet Analysis of Augmented Sixth Chords',
        'LeadSheetAnalysisOfAugmentedSixthChords',
      ),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('augmented-sixths', 'write'),
  },
  {
    id: 'augmented-sixths-in-music',
    chapter: 21,
    title: 'Augmented sixths in music',
    summary: 'Where they come in a phrase, and how they sound.',
    sections: [
      section('21.5', 'Examples with Augmented Sixth Chords', 'ExamplesWithAugmentedSixthChords'),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('augmented-sixths', 'hear'),
  },
  {
    id: 'distinguishing-chromatic-harmonies',
    chapter: 21,
    title: 'Telling chromatic chords apart',
    summary: 'Secondary, borrowed, Neapolitan or augmented sixth? A few questions decide.',
    sections: [
      section(
        '21.6',
        'Distinguishing Between Chromatic Harmonies',
        'DistinguishingBetweenChromaticHarmonies',
      ),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('chromatic.distinguish', 'read'),
  },
  {
    id: 'descending-chromatic-bass-lines',
    chapter: 21,
    title: 'Descending chromatic bass lines',
    summary: 'A bass that slides down by half steps, and the chords above it.',
    sections: [section('21.7', 'Descending Chromatic Bass Lines', 'DescendingChromaticBassLines')],
    reading: 'augmentedSixths',
    tryIt: tryIt('augmented-sixths', 'hear', 1),
  },
  {
    id: 'chromatic-pre-dominant-chords',
    chapter: 21,
    title: 'Chromatic pre-dominant chords',
    summary: 'All the ways to lead to V, diatonic and chromatic.',
    sections: [section('21.8', 'Chromatic Pre-Dominant Chords', 'ChromaticPreDominantChords')],
    reading: 'augmentedSixths',
    tryIt: tryIt('chromatic.distinguish', 'read', 1),
  },
  // Chapter 22
  {
    id: 'modulation',
    chapter: 22,
    title: 'Modulation',
    summary: 'A change of key inside a piece, and the pop "key change".',
    sections: [section('22.1', 'Modulation', 'ModulationIntroduction')],
    reading: 'modulation',
    tryIt: tryIt('modulation.pivot', 'hear'),
  },
  {
    id: 'tonicization-versus-modulation',
    chapter: 22,
    title: 'Tonicization or modulation?',
    summary: 'A new key needs a cadence to confirm it: ii⁶–I⁶₄–V–I.',
    sections: [section('22.2', 'Tonicization versus Modulation', 'TonicizationVersusModulation')],
    reading: 'modulation',
    tryIt: tryIt('modulation.pivot', 'read'),
  },
  {
    id: 'key-relationships',
    chapter: 22,
    title: 'Closely related keys',
    summary: 'The five keys one accidental away, where most modulations go.',
    sections: [section('22.3', 'Key Relationships', 'KeyRelationships')],
    reading: 'modulation',
    tryIt: tryIt('modulation.related', 'read'),
  },
  {
    id: 'diatonic-pivot-chords',
    chapter: 22,
    title: 'Diatonic pivot chords',
    summary: 'One chord, two numerals: vi in C is ii in G.',
    sections: [
      section(
        '22.4',
        'Modulations with Diatonic Pivot Chords',
        'ModulationsWithDiatonicPivotChords',
      ),
    ],
    reading: 'modulation',
    tryIt: tryIt('modulation.pivot', 'read', 1),
  },
  {
    id: 'recognizing-the-new-key',
    chapter: 22,
    title: 'Finding the new key',
    summary: 'New accidentals, the sharpest sharp, and the cadence that confirms it.',
    sections: [
      section(
        '22.5',
        'How to Recognize a Key After a Modulation',
        'HowToRecognizeAKeyAfterAModulation',
      ),
    ],
    reading: 'modulation',
    tryIt: tryIt('modulation.pivot', 'read', 2),
  },
  {
    id: 'chromatic-pivot-chords',
    chapter: 22,
    title: 'Chromatic pivot chords',
    summary: 'Secondary, borrowed and Neapolitan chords as pivots to farther keys.',
    sections: [
      section(
        '22.6',
        'Modulations with Chromatic Pivot Chords',
        'ModulationsWithChromaticPivotChords',
      ),
    ],
    reading: 'chromaticModulation',
    tryIt: tryIt('modulation.pivot', 'read', 3),
  },
  {
    id: 'modulation-without-pivots',
    chapter: 22,
    title: 'Modulation without a pivot',
    summary: 'Direct, common-tone and sequential modulation, and chromatic mediants.',
    sections: [
      section('22.7', 'Modulations Without Pivot Chords', 'ModulationsWithoutPivotChords'),
    ],
    reading: 'chromaticModulation',
    tryIt: tryIt('modulation.pivot', 'hear', 1),
  },
  // Chapter 23
  {
    id: 'enharmonic-modulation',
    chapter: 23,
    title: 'Enharmonic modulation',
    summary: 'A harmonic pun: one sound, spelled two ways, in two keys.',
    sections: [section('23.1', 'Enharmonic Modulation', 'EnharmonicModulationIntroduction')],
    reading: 'enharmonicModulation',
    tryIt: tryIt('modulation.enharmonic', 'read'),
  },
  {
    id: 'v7-and-german-sixth-pivots',
    chapter: 23,
    title: 'V⁷ and the German sixth as pivots',
    summary: 'G–B–D–F in C is G–B–D–E♯ in B minor: a half step to a new key.',
    sections: [section('23.2', 'The V7 and Ger+6 as Pivot Chords', 'TheV7andGer6asPivotChords')],
    reading: 'enharmonicModulation',
    tryIt: tryIt('modulation.enharmonic', 'read', 0),
  },
  {
    id: 'diminished-seventh-pivots',
    chapter: 23,
    title: 'The diminished seventh as a pivot',
    summary: 'One diminished seventh, four keys; and the augmented triad, three.',
    sections: [
      section(
        '23.3',
        'The Fully Diminished Seventh as Pivot Chord',
        'TheFullyDiminishedSeventhAsPivotChord',
      ),
    ],
    reading: 'enharmonicModulation',
    tryIt: tryIt('modulation.enharmonic', 'read', 1),
  },
  // Chapter 24
  {
    id: 'binary-and-ternary',
    chapter: 24,
    title: 'Binary and ternary form',
    summary: 'A piece in two parts or three: sections, reprises and repeat signs.',
    sections: [section('24.1', 'Binary and Ternary Form', 'BinaryAndTernaryIntroduction')],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'read', 1),
  },
  {
    id: 'sectional-and-continuous',
    chapter: 24,
    title: 'Sectional or continuous',
    summary: 'Could the first section end the piece? Then the form is sectional.',
    sections: [section('24.2', 'Sectional versus Continuous', 'SectionalVersusContinuous')],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'read'),
  },
  {
    id: 'balanced-binary',
    chapter: 24,
    title: 'Balanced binary',
    summary: 'The first half’s ending, in a new key, comes back in the tonic to end the second.',
    sections: [section('24.3', 'Balanced Binary', 'BalancedBinary')],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'read', 2),
  },
  {
    id: 'rounded-binary',
    chapter: 24,
    title: 'Rounded binary',
    summary: 'Something new to begin the second half, then the opening comes back.',
    sections: [section('24.4', 'Rounded Binary', 'RoundedBinary')],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'hear', 1),
  },
  {
    id: 'simple-binary',
    chapter: 24,
    title: 'Simple binary and the binary principle',
    summary:
      'Two halves and no return; and the plan nearly every binary form follows: away, then home.',
    sections: [
      section('24.5', 'Simple Binary', 'SimpleBinary'),
      section('24.6', 'Binary Principle', 'BinaryPrinciple'),
    ],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'read', 2),
  },
  {
    id: 'ternary-form',
    chapter: 24,
    title: 'Ternary form',
    summary: 'A B A: a middle section that could stand alone, then the first again, whole.',
    sections: [section('24.7', 'Ternary Form', 'TernaryForm')],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'hear', 2),
  },
  {
    id: 'rounded-binary-or-ternary',
    chapter: 24,
    title: 'Rounded binary or ternary?',
    summary:
      'How long the middle is, whether it could stand alone, and when the piece was written.',
    sections: [
      section(
        '24.8',
        'Distinguishing between Rounded Binary and Ternary',
        'DistinguishingBetweenRoundedBinaryAndTernary',
      ),
    ],
    reading: 'binaryTernary',
    tryIt: tryIt('form.binary', 'read', 3),
  },
  // Chapter 25
  {
    id: 'sonata-form',
    chapter: 25,
    title: 'Sonata form',
    summary:
      'Exposition, development, recapitulation: the second theme away from home, then in the tonic.',
    sections: [section('25.1', 'Sonata Form', 'SonataIntroduction')],
    reading: 'sonataRondo',
    tryIt: tryIt('form.large', 'read'),
  },
  {
    id: 'structural-functions',
    chapter: 25,
    title: 'The four structural functions',
    summary: 'What a passage does: present a theme, move between, develop, or end.',
    sections: [
      section('25.2', 'The Four Structural Functions in Music', 'FourStructuralFunctions'),
    ],
    reading: 'sonataRondo',
    tryIt: tryIt('form.large', 'hear'),
  },
  {
    id: 'rondo-form',
    chapter: 25,
    title: 'Rondo form',
    summary:
      'A refrain that keeps returning, in the tonic, between episodes; and the sonata rondo.',
    sections: [section('25.3', 'Rondo Form', 'RondoForm')],
    reading: 'sonataRondo',
    tryIt: tryIt('form.large', 'read', 1),
  },
  {
    id: 'rondo-character',
    chapter: 25,
    title: 'Rondo character',
    summary: 'Quick, light and tuneful: how a rondo usually sounds.',
    sections: [section('25.4', 'Rondo Character', 'RondoCharacter')],
    reading: 'sonataRondo',
    tryIt: tryIt('form.large', 'hear', 1),
  },
  {
    id: 'multimovement-forms',
    chapter: 25,
    title: 'Forms in a multimovement piece',
    summary: 'Which forms a Classical sonata, symphony or quartet usually puts in which movement.',
    sections: [
      section('25.5', 'Standard Forms in a Multimovement Classical Piece', 'SonataAndRondoForms-6'),
    ],
    reading: 'sonataRondo',
    tryIt: tryIt('form.large', 'read', 2),
  },
  // Chapter 26
  {
    id: 'voice-leading',
    chapter: 26,
    title: 'Voice leading and types of motion',
    summary: 'Four voices, SATB, and the four ways two voices can move.',
    sections: [
      section('26.1', 'Voice Leading', 'VoiceLeading'),
      section('26.2', 'Types of Motion', 'TypesOfMotion'),
    ],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'read'),
  },
  {
    id: 'objectionable-parallels',
    chapter: 26,
    title: 'Parallel 5ths and octaves',
    summary: 'Why two voices must not move together in perfect 5ths or octaves.',
    sections: [section('26.3', 'Objectionable Parallels', 'ObjectionableParallels')],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'hear'),
  },
  {
    id: 'ranges-and-melody',
    chapter: 26,
    title: 'Voice ranges and the rules of melody',
    summary: 'Where each voice sings, and how to keep each line singable.',
    sections: [
      section('26.4', 'Voice Ranges', 'VoiceRanges'),
      section('26.5', 'Rules of Melody', 'RulesOfMelody'),
    ],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'read', 1),
  },
  {
    id: 'rules-of-spacing',
    chapter: 26,
    title: 'Spacing',
    summary: 'Upper voices within an octave, no crossing, wide gaps at the bottom.',
    sections: [section('26.6', 'Rules of Spacing', 'RulesOfSpacing')],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'read', 2),
  },
  {
    id: 'root-position-triads',
    chapter: 26,
    title: 'Root-position triads in four parts',
    summary: 'Double the root, and move the upper voices by how far the bass moves.',
    sections: [
      section(
        '26.7',
        'Voice Leading Root Position Triads in Four Parts',
        'VoiceLeadingFourPartsRootPosition',
      ),
    ],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.realize', 'write'),
  },
  {
    id: 'first-inversion-triads',
    chapter: 26,
    title: 'First-inversion triads',
    summary: "Don't double the bass, except in diminished chords.",
    sections: [
      section('26.8', 'Voice Leading First-Inversion Triads', 'VoiceLeadingFirstInversionTriads'),
    ],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.realize', 'write', 1),
  },
  {
    id: 'second-inversion-triads',
    chapter: 26,
    title: 'Second-inversion triads',
    summary: 'A six-four chord doubles its bass.',
    sections: [
      section('26.9', 'Voice Leading Second Inversion Triads', 'VoiceLeadingSecondInversionTriads'),
    ],
    reading: 'sixFourVoiceLeading',
    tryIt: tryIt('voice-leading.realize', 'play', 1),
  },
  {
    id: 'special-situations',
    chapter: 26,
    title: 'Roots a step apart: watch the 5ths',
    summary: 'ii⁶ to I⁶₄ and I to vii°⁶: keep the 5th below the root.',
    sections: [section('26.10', 'Special Situations', 'SpecialSituations')],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'read'),
  },
  {
    id: 'six-four-chords',
    chapter: 26,
    title: 'The kinds of six-four chord',
    summary: 'Pedal, passing and cadential: where a six-four may go.',
    sections: [section('26.11', 'Types of Six-Four Chords', 'TypesOfSixFourChords')],
    reading: 'sixFourVoiceLeading',
    tryIt: tryIt('voice-leading.realize', 'write', 1),
  },
  {
    id: 'doubling-rules',
    chapter: 26,
    title: 'Doubling: a summary',
    summary: 'Which note to double in every triad, in one table.',
    sections: [section('26.12', 'Summary of Doubling Rules for Triads', 'SummaryOfDoublingRules')],
    reading: 'partWriting',
    tryIt: tryIt('voice-leading.errors', 'read', 1),
  },
  // Chapter 27
  {
    id: 'voice-leading-seventh-chords',
    chapter: 27,
    title: 'Voice leading seventh chords',
    summary: 'The 7th falls by step; the other voices move to the nearest note.',
    sections: [section('27.1', 'Voice Leading Seventh Chords', 'VoiceLeadingSeventhChordsIntro')],
    reading: 'seventhsVoiceLeading',
    tryIt: tryIt('voice-leading.sevenths', 'write'),
  },
  {
    id: 'successive-seventh-chords',
    chapter: 27,
    title: 'Seventh chord after seventh chord',
    summary: 'Complete and incomplete sevenths take turns around the circle of fifths.',
    sections: [
      section('27.2', 'Voice Leading Successive Seventh Chords', 'SuccessiveSeventhChords'),
    ],
    reading: 'seventhsVoiceLeading',
    tryIt: tryIt('voice-leading.sevenths', 'write', 1),
  },
  {
    id: 'v7-to-i',
    chapter: 27,
    title: 'V⁷ to I',
    summary: 'Strict and free resolutions, and a complete or incomplete tonic.',
    sections: [section('27.3', 'Voice Leading the V7 to I Progression', 'V7toIVoiceLeading')],
    reading: 'seventhsVoiceLeading',
    tryIt: tryIt('voice-leading.sevenths', 'read'),
  },
  {
    id: 'resolving-vii-seventh',
    chapter: 27,
    title: 'Resolving vii°⁷, and when to use sevenths',
    summary: 'A chord of tendency tones, and where sevenths belong in a phrase.',
    sections: [
      section('27.4', 'The Special Resolution of vii°7 (and viiø7)', 'SpecialResolutionOfVII7'),
      section('27.5', 'When to Use Seventh Chords', 'WhenToUseSeventhChords'),
    ],
    reading: 'seventhsVoiceLeading',
    tryIt: tryIt('voice-leading.sevenths', 'read', 2),
  },
  // Chapter 28
  {
    id: 'ncts-in-four-parts',
    chapter: 28,
    title: 'Non-chord tones in four parts',
    summary: 'An eighth beside a chord tone: passing tones, neighbours, suspensions and more.',
    sections: [section('28.1', 'Voice Leading With Non-Chord Tones', 'VoiceLeadingNCTsIntro')],
    reading: 'nctVoiceLeading',
    tryIt: tryIt('voice-leading.ncts', 'write'),
  },
  {
    id: 'ncts-and-parallels',
    chapter: 28,
    title: 'Non-chord tones and parallels',
    summary: 'A non-chord tone can make the 5ths its chord tones avoided, or clash with another.',
    sections: [
      section('28.2', 'Avoiding Objectionable Parallels', 'AvoidingObjectionableParallels'),
    ],
    reading: 'nctVoiceLeading',
    tryIt: tryIt('voice-leading.ncts', 'read'),
  },
  {
    id: 'adding-ncts',
    chapter: 28,
    title: 'Adding non-chord tones to a progression',
    summary: 'Which non-chord tone fits a repeated note, a step, or a leap of a 3rd.',
    sections: [section('28.3', 'Adding Non-Chord Tones to a Chord Progression', 'AddingsNCTs')],
    reading: 'nctVoiceLeading',
    tryIt: tryIt('voice-leading.ncts', 'write', 1),
  },
  // Chapter 29
  {
    id: 'voice-leading-secondary',
    chapter: 29,
    title: 'Voice leading secondary chords',
    summary:
      'Like any dominant: the leading tone rises, the 7th falls, a raised 3rd may slip to the next 7th.',
    sections: [section('29.1', 'Voice Leading Secondary Chords', 'VoiceLeadingSecondaryChords')],
    reading: 'secondaryDominants',
    tryIt: tryIt('voice-leading.chromatic', 'write'),
  },
  {
    id: 'voice-leading-borrowed',
    chapter: 29,
    title: 'Voice leading borrowed chords',
    summary: 'Like their diatonic twins, with ♭6̂ falling by step.',
    sections: [section('29.2', 'Voice Leading Borrowed Chords', 'VoiceLeadingBorrowedChords')],
    reading: 'mixture',
    tryIt: tryIt('voice-leading.chromatic', 'write', 1),
  },
  {
    id: 'voice-leading-neapolitan',
    chapter: 29,
    title: 'Voice leading the Neapolitan',
    summary: 'Double the bass, and let ♭2̂ fall.',
    sections: [
      section('29.3', 'Voice Leading the Neapolitan Chord', 'VoiceLeadingNeapolitanChord'),
    ],
    reading: 'neapolitan',
    tryIt: tryIt('voice-leading.chromatic', 'write', 2),
  },
  {
    id: 'voice-leading-augmented-sixths',
    chapter: 29,
    title: 'Voice leading augmented sixths',
    summary: '♯4̂ rises and ♭6̂ falls, both to 5̂.',
    sections: [
      section('29.4', 'Voice Leading Augmented Sixth Chords', 'VoiceLeadingAugmentedSixthChords'),
    ],
    reading: 'augmentedSixths',
    tryIt: tryIt('voice-leading.chromatic', 'read', 2),
  },
  // Chapter 30 (M7c: species counterpoint; 30.7–30.8 come in M7d)
  {
    id: 'species-counterpoint',
    chapter: 30,
    title: 'Species counterpoint',
    summary: 'Two independent lines against a cantus firmus, in five steps of rhythm.',
    sections: [section('30.1', 'Species Counterpoint', 'SpeciesCounterpoint')],
    reading: 'speciesCounterpoint',
    tryIt: tryIt('counterpoint.first', 'read'),
  },
  {
    id: 'first-species',
    chapter: 30,
    title: 'First species: note against note',
    summary: 'All consonances, perfect ones by contrary motion, and a cadence on the leading tone.',
    sections: [section('30.2', 'First Species', 'FirstSpecies')],
    reading: 'firstSpecies',
    tryIt: tryIt('counterpoint.first', 'write'),
  },
  {
    id: 'second-species',
    chapter: 30,
    title: 'Second species: two against one',
    summary: 'A consonant downbeat, and a passing tone on the weak half.',
    sections: [section('30.3', 'Second Species', 'SecondSpecies')],
    reading: 'secondSpecies',
    tryIt: tryIt('counterpoint.second', 'write'),
  },
  {
    id: 'third-species',
    chapter: 30,
    title: 'Third species: four against one',
    summary: 'Passing tones, neighbours and the cambiata between consonant downbeats.',
    sections: [section('30.4', 'Third Species', 'ThirdSpecies')],
    reading: 'thirdSpecies',
    tryIt: tryIt('counterpoint.third', 'write'),
  },
  {
    id: 'fourth-species',
    chapter: 30,
    title: 'Fourth species: suspensions',
    summary: 'Tied over the barline: 7–6 and 4–3 resolve down by step.',
    sections: [section('30.5', 'Fourth Species', 'FourthSpecies')],
    reading: 'fourthSpecies',
    tryIt: tryIt('counterpoint.fourth', 'write'),
  },
  {
    id: 'fifth-species',
    chapter: 30,
    title: 'Fifth species: florid counterpoint',
    summary: 'The other species mixed, for a line that sounds like music.',
    sections: [section('30.6', 'Fifth Species', 'FifthSpecies')],
    reading: 'fifthSpecies',
    tryIt: tryIt('counterpoint.fourth', 'read', 1),
  },
  {
    id: 'invention-expositions',
    chapter: 30,
    title: 'Invention expositions',
    summary: 'Four bars, I–I–V–V–I: one theme in each voice, at home and a 5th up.',
    sections: [section('30.7', 'Invention Expositions', 'InventionExpositions')],
    reading: 'inventionExpositions',
    // No drill of its own (DECISIONS "M7d decisions"): hear a theme come back a 5th up.
    tryIt: tryIt('fugue.answers', 'hear'),
  },
  {
    id: 'fugue-analysis',
    chapter: 30,
    title: 'Fugue analysis',
    summary: 'Subject, answer, countersubject and episode; real and tonal answers.',
    sections: [section('30.8', 'Fugue Analysis', 'FugueAnalysis')],
    reading: 'fugueAnalysis',
    tryIt: tryIt('fugue.answers', 'read'),
  },
];

const BY_ID = new Map(LESSONS.map((l) => [l.id, l]));

export function lessonById(id: string): Lesson | undefined {
  return BY_ID.get(id);
}

export function lessonsOfChapter(chapterNumber: number): Lesson[] {
  return LESSONS.filter((l) => l.chapter === chapterNumber);
}

export function chapterByNumber(n: number): Chapter | undefined {
  return CHAPTERS.find((c) => c.number === n);
}

/** The lesson before and after, in course order (across chapters). */
export function neighbours(id: string): { previous?: Lesson; next?: Lesson } {
  const i = LESSONS.findIndex((l) => l.id === id);
  if (i < 0) return {};
  return { previous: LESSONS[i - 1], next: LESSONS[i + 1] };
}

/** The lesson a drill belongs to: the one whose sections include the drill's book section. */
export function lessonOfSection(sectionNumber: string): Lesson | undefined {
  return LESSONS.find((l) => l.sections.some((s) => s.number === sectionNumber));
}
