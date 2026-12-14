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
