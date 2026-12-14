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
  chapter(4, 'Basics of Rhythm', 'BasicsOfRhythm', 'M5'),
  chapter(5, 'Intervals', 'Intervals', 'M4a'),
  chapter(6, 'Triads', 'Triads', 'M4b'),
  chapter(7, 'Roman Numerals and Cadences', 'RomanNumeralsAndCadences', 'M4b'),
  chapter(8, 'Seventh Chords', 'SeventhChords', 'M4b'),
  chapter(9, 'Harmonic Progression and Harmonic Function', 'HarmonicProgression', 'M6'),
  chapter(10, 'Non-Chord Tones', 'NonChordTones', 'M8'),
  chapter(11, 'Melodic Analysis', 'MelodicAnalysis', 'M8'),
  chapter(12, 'Form in Popular Music', 'FormInPopularMusic', 'M8'),
  chapter(13, 'Phrases in Combination', 'PhrasesInCombination', 'M8'),
  chapter(14, 'Accompanimental Textures', 'AccompanimentalTexture', 'M8'),
  chapter(15, 'Creating Contrast Between Sections', 'CreatingContrast', 'M8'),
  chapter(16, 'Figured Bass', 'FiguredBass', 'M6'),
  chapter(17, 'Secondary Dominant Chords', 'SecondaryDominants', 'M6'),
  chapter(18, 'Secondary Diminished Chords', 'SecondaryDiminishedChords', 'M6'),
  chapter(19, 'Mode Mixture', 'ModeMixture', 'M6'),
  chapter(20, 'The Neapolitan Chord', 'Neapolitan', 'M6'),
  chapter(21, 'Augmented Sixth Chords', 'AugmentedSixthChords', 'M6'),
  chapter(22, 'Modulation', 'Modulation', 'M6'),
  chapter(23, 'Enharmonic Modulation', 'EnharmonicModulation', 'M6'),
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
