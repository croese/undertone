/**
 * "Further reading" links for lessons (PLAN §8 "How to write each lesson", step 3): every source's matching
 * section, whatever its license (linking is always allowed). Sources and licenses: docs/SOURCES.md.
 *
 * Every URL here was checked to exist (December 2026; the M6a and M6b harmony pages on 2026-12-14, the M6c modulation pages on 2026-12-15, the M7 voice-leading pages on 2026-12-15, the M7b non-chord-tone pages on 2026-12-17, the M7c counterpoint pages on 2026-12-17, the M7d fugue pages on 2026-12-17, the M8a melody pages on 2026-12-17, the M8b phrase and pop-form pages on 2026-12-18, the M8c texture and contrast pages on 2026-12-18, the M8d form pages and the M9 jazz, 20th-century and set-theory pages on 2026-12-18, the M9d twelve-tone pages on 2026-12-19, the two pop-schema pages on 2026-12-20, the performance-marking pages on 2026-12-21, the Schmidt-Jones scale and interval pages on 2026-12-22, and its pickup and syncopation pages on 2026-12-23). Where a source has no page of its own for a topic,
 * the nearest chapter or section page is used. Open Music Theory and Mount are linked on LibreTexts: their
 * Pressbooks sites refuse automated checks, and the LibreTexts copies carry the same text and license.
 */

export type SourceId = 'hutchinson' | 'omt' | 'schmidtJones' | 'mount' | 'mt21c';

export interface Source {
  id: SourceId;
  /** Short credit, e.g. "Open Music Theory (Gotham et al.)". */
  name: string;
  license: string;
}

export const SOURCES: Record<SourceId, Source> = {
  hutchinson: {
    id: 'hutchinson',
    name: 'Music Theory for the 21st-Century Classroom (Hutchinson)',
    license: 'GNU FDL',
  },
  omt: { id: 'omt', name: 'Open Music Theory 2e (Gotham et al.)', license: 'CC BY-SA 4.0' },
  schmidtJones: {
    id: 'schmidtJones',
    name: 'Understanding Basic Music Theory (Schmidt-Jones)',
    license: 'CC BY 3.0',
  },
  mount: { id: 'mount', name: 'Fundamentals, Function, and Form (Mount)', license: 'CC BY-NC 4.0' },
  mt21c: { id: 'mt21c', name: 'Music Theory 21c (Acevedo & Rush)', license: 'CC BY-NC-SA 4.0' },
};

export interface ReadingLink {
  source: SourceId;
  /** The page's title in that source. */
  title: string;
  url: string;
}

const OMT =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/01%3A_Fundamentals/';
const OMT_HARMONY =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/04%3A_Diatonic_Harmony_Tonicization_and_Modulation/';
const OMT_COUNTERPOINT =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/02%3A_Counterpoint_and_Galant_Schemas/';
const OMT_FORM =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/03%3A_Form/';
const OMT_POP =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/07%3A_Popular_Music/';
const omtPop = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_POP + path,
});
const OMT_JAZZ =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/06%3A_Jazz/';
const omtJazz = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_JAZZ + path,
});
const OMT_20TH =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/08%3A_20th-_and_21st-Century_Techniques/';
const omt20th = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_20TH + path,
});
const OMT_TWELVE_TONE =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/09%3A_Twelve-Tone_Music/';
const omtTwelveTone = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_TWELVE_TONE + path,
});
const OMT_ORCHESTRATION =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/10%3A_Orchestration/';
const omtOrchestration = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_ORCHESTRATION + path,
});
const omtForm = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_FORM + path,
});
const omtCp = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_COUNTERPOINT + path,
});
const SJ =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Understanding_Basic_Music_Theory_(Schmidt-Jones)/';
const MOUNT =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Fundamentals_Function_and_Form_(Mount)/';
const MT21C = 'https://tobyrush.com/book/text/';

const omt = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT + path,
});
const sj = (path: string, title: string): ReadingLink => ({
  source: 'schmidtJones',
  title,
  url: SJ + path,
});
const mount = (path: string, title: string): ReadingLink => ({
  source: 'mount',
  title,
  url: MOUNT + path,
});
const mt21c = (path: string, title: string): ReadingLink => ({
  source: 'mt21c',
  title,
  url: MT21C + path,
});

const omtHarmony = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_HARMONY + path,
});
const OMT_CHROMATIC =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/05%3A_Chromaticism/';
const omtChromatic = (path: string, title: string): ReadingLink => ({
  source: 'omt',
  title,
  url: OMT_CHROMATIC + path,
});
const MOUNT_HARMONY = '02%3A_Diatonic_Polyphony_and_Functional_Harmony/';
const MOUNT_CHROMATIC = '03%3A_Modulation_and_Chromatic_Harmony/';

/** Pages reused by several topics. */
const P = {
  omtNotation: omt(
    '1.02%3A_Notation_of_Notes_Clefs_and_Ledger_Lines',
    'Notation of Notes, Clefs, and Ledger Lines',
  ),
  omtClefs: omt('1.03%3A_Reading_Clefs', 'Reading Clefs'),
  omtKeyboard: omt('1.04%3A_The_Keyboard_and_the_Grand_Staff', 'The Keyboard and the Grand Staff'),
  omtSteps: omt(
    '1.05%3A_Half_Steps_Whole_Steps_and_Accidentals',
    'Half Steps, Whole Steps, and Accidentals',
  ),
  omtAspn: omt(
    '1.06%3A_American_Standard_Pitch_Notation_(ASPN)',
    'American Standard Pitch Notation (ASPN)',
  ),
  omtMajor: omt(
    '1.12%3A_Major_Scales_Scale_Degrees_and_Key_Signatures',
    'Major Scales, Scale Degrees, and Key Signatures',
  ),
  omtMinor: omt(
    '1.13%3A_Minor_Scales_Scale_Degrees_and_Key_Signatures',
    'Minor Scales, Scale Degrees, and Key Signatures',
  ),
  omtIntervals: omt('1.15%3A_Intervals', 'Intervals'),
  sjStaff: sj('01%3A_Notation_-_Pitch/1.01%3A_The_Staff', 'The Staff'),
  sjClef: sj('01%3A_Notation_-_Pitch/1.02%3A_Clef', 'Clef'),
  sjAccidentals: sj(
    '01%3A_Notation_-_Pitch/1.03%3A_Pitch-_Sharp_Flat_and_Natural_Notes',
    'Pitch: Sharp, Flat, and Natural Notes',
  ),
  sjKeySig: sj('01%3A_Notation_-_Pitch/1.04%3A_Key_Signature', 'Key Signature'),
  sjEnharmonic: sj('01%3A_Notation_-_Pitch/1.05%3A_Enharmonic_Spelling', 'Enharmonic Spelling'),
  sjOctaves: sj(
    '06%3A_Notes_and_Scales/6.01%3A_Octaves_and_the_Major-Minor_Tonal_System',
    'Octaves and the Major-Minor Tonal System',
  ),
  sjSteps: sj(
    '06%3A_Notes_and_Scales/6.02%3A_Half_Steps_and_Whole_Steps',
    'Half Steps and Whole Steps',
  ),
  sjMajor: sj('06%3A_Notes_and_Scales/6.03%3A_Major_Keys_and_Scales', 'Major Keys and Scales'),
  sjMinor: sj('06%3A_Notes_and_Scales/6.04%3A_Minor_Keys_and_Scales', 'Minor Keys and Scales'),
  sjInterval: sj('06%3A_Notes_and_Scales/6.05%3A_Interval', 'Interval'),
  sjCircle: sj('06%3A_Notes_and_Scales/6.07%3A_The_Circle_of_Fifths', 'The Circle of Fifths'),
  mountPitch: mount('01%3A_Fundamentals/1.05%3A_Pitch', 'Pitch'),
  mountMajor: mount('01%3A_Fundamentals/1.06%3A_Major_Scales', 'Major Scales'),
  mountMinor: mount('01%3A_Fundamentals/1.07%3A_Minor_Scales', 'Minor Scales'),
  mountMajorKeys: mount(
    '01%3A_Fundamentals/1.08%3A_Major_Keys_and_Key_Signatures',
    'Major Keys and Key Signatures',
  ),
  mountMinorKeys: mount(
    '01%3A_Fundamentals/1.09%3A_Minor_Keys_and_Key_Signatures',
    'Minor Keys and Key Signatures',
  ),
  mountCircle: mount('01%3A_Fundamentals/1.10%3A_The_Circle_of_Fifths', 'The Circle of Fifths'),
  mountIntervals: mount(
    '02%3A_Diatonic_Polyphony_and_Functional_Harmony/2.01%3A_Intervals',
    'Intervals',
  ),
  mt21cNotation: mt21c('not/not01.html', 'Notating Music: Pitch'),
  mt21c12tet: mt21c('ftt/ftt01.html', 'Twelve-Tone Equal Temperament'),
  mt21cMajor: mt21c('ftt/ftt02.html', 'Major Scales & Key Signatures'),
  mt21cMinor: mt21c('ftt/ftt03.html', 'Minor Scales & Modes'),
  mt21cIntervals: mt21c('ftt/ftt04.html', 'Intervals'),
  omtTriads: omt('1.16%3A_Triads', 'Triads'),
  omtSevenths: omt('1.17%3A_Seventh_Chords', 'Seventh Chords'),
  omtFigures: omt('1.18%3A_Inversion_and_Figured_Bass', 'Inversion and Figured Bass'),
  omtRoman: omt(
    '1.19%3A_Roman_Numerals_and_SATB_Chord_Construction',
    'Roman Numerals and SATB Chord Construction',
  ),
  omtPredominants: omtHarmony(
    '4.03%3A_Strengthening_Endings_with_Strong_Predominants',
    'Strengthening Endings with Strong Predominants',
  ),
  omtCadentialSixFour: omtHarmony(
    '4.05%3A_Strengthening_Endings_with_Cadential_6_4',
    'Strengthening Endings with Cadential 6/4',
  ),
  omtPhraseModel: omtHarmony(
    '4.07%3A_Performing_Harmonic_Analysis_Using_the_Phrase_Model',
    'Performing Harmonic Analysis Using the Phrase Model',
  ),
  omtSixFours: omtHarmony(
    '4.09%3A_6_4_Chords_as_Forms_of_Prolongation',
    '6/4 Chords as Forms of Prolongation',
  ),
  omtTonicization: omtHarmony('4.14%3A_Tonicization', 'Tonicization'),
  omtEmbellishing: omtHarmony('4.04%3A_Embellishing_Tones', 'Embellishing Tones'),
  mountNonharmonic: mount(MOUNT_HARMONY + '2.05%3A_Nonharmonic_Tones', 'Nonharmonic Tones'),
  mountFunction: mount(
    MOUNT_HARMONY + '2.12%3A_Phrases_Cadences_and_Harmonic_Function',
    'Phrases, Cadences, and Harmonic Function',
  ),
  mountPredominant: mount(
    MOUNT_HARMONY + '2.14%3A_The_Pre-Dominant_Function',
    'The Pre-Dominant Function',
  ),
  mountSequences: mount(
    MOUNT_HARMONY + '2.15%3A_Diatonic_Descending-fifth_Sequences',
    'Diatonic Descending-fifth Sequences',
  ),
  mountFiguredBass: mount(MOUNT_HARMONY + '2.11%3A_Figured_Bass', 'Figured Bass'),
  mountFullyDiminished: mount(
    MOUNT_HARMONY + '2.10%3A_Fully-diminished_Seventh_Chords',
    'Fully-diminished Seventh Chords',
  ),
  mountApplied: mount(MOUNT_CHROMATIC + '3.01%3A_Applied_Chords', 'Applied Chords'),
  mountMixture: mount(MOUNT_CHROMATIC + '3.03%3A_Mixture', 'Mixture'),
  mountNeapolitan: mount(MOUNT_CHROMATIC + '3.05%3A_The_Neapolitan_Chord', 'The Neapolitan Chord'),
  mountAugmentedSixths: mount(
    MOUNT_CHROMATIC + '3.06%3A_Augmented_Sixth_Sonorities',
    'Augmented Sixth Sonorities',
  ),
  omtMixture: omtChromatic('5.01%3A_Modal_Mixture', 'Modal Mixture'),
  omtNeapolitan: omtChromatic('5.02%3A_Neapolitan_6th_(II6)', 'Neapolitan 6th (♭II6)'),
  omtAugmentedSixths: omtChromatic('5.03%3A_Augmented_Sixth_Chords', 'Augmented Sixth Chords'),
  mt21cMajorHarmony: mt21c('beg/beg03.html', 'Major Diatonic Harmony'),
  mt21cChromatic: mt21c('adv/adv01.html', 'Chromatic Harmony'),
  omtModulation: omtHarmony(
    '4.15%3A_Extended_Tonicization_and_Modulation_to_Closely_Related_Keys',
    'Extended Tonicization and Modulation to Closely Related Keys',
  ),
  omtV7: omtHarmony('4.02%3A_Strengthening_Endings_with_V7', 'Strengthening Endings with V7'),
  omtPredominantSevenths: omtHarmony(
    '4.13%3A_Predominant_Seventh_Chords',
    'Predominant Seventh Chords',
  ),
  omtChromaticModulation: omtChromatic('5.06%3A_Chromatic_Modulation', 'Chromatic Modulation'),
  omtDiminishedSevenths: omtChromatic(
    '5.07%3A_Reinterpreting_Diminished_Seventh_Chords',
    'Reinterpreting Diminished Seventh Chords',
  ),
  mountModulation: mount(MOUNT_CHROMATIC + '3.02%3A_Modulation', 'Modulation'),
  omtCadences: {
    source: 'omt',
    title: 'Introduction to Harmony, Cadences, and Phrase Endings',
    url: OMT_HARMONY + '4.01%3A_Introduction_to_Harmony_Cadences_and_Phrase_Endings',
  } satisfies ReadingLink,
  sjTriads: sj('07%3A_Harmony_and_Form/7.01%3A_Triads', 'Triads'),
  sjNamingTriads: sj('07%3A_Harmony_and_Form/7.02%3A_Naming_Triads', 'Naming Triads'),
  sjBeyondTriads: sj(
    '07%3A_Harmony_and_Form/7.04%3A_Beyond_Triads-_Naming_Other_Chords',
    'Beyond Triads: Naming Other Chords',
  ),
  sjAnalysis: sj(
    '07%3A_Harmony_and_Form/7.05%3A_Beginning_Harmonic_Analysis',
    'Beginning Harmonic Analysis',
  ),
  sjCadence: sj('07%3A_Harmony_and_Form/7.06%3A_Candence', 'Cadence'),
  mountTriads: mount('02%3A_Diatonic_Polyphony_and_Functional_Harmony/2.03%3A_Triads', 'Triads'),
  mountSevenths: mount(
    '02%3A_Diatonic_Polyphony_and_Functional_Harmony/2.08%3A_Seventh_Chords',
    'Seventh Chords',
  ),
  mountCadences: mount(
    '02%3A_Diatonic_Polyphony_and_Functional_Harmony/2.12%3A_Phrases_Cadences_and_Harmonic_Function',
    'Phrases, Cadences, and Harmonic Function',
  ),
  omtOther: omt('1.07%3A_Other_Aspects_of_Notation', 'Other Aspects of Notation'),
  sjTempo: sj('02%3A_Notation_-_Time/2.08%3A_Tempo', 'Tempo'),
  sjRepeats: sj(
    '02%3A_Notation_-_Time/2.09%3A_Repeats_and_Other_Musical_Road_Map_Signs',
    'Repeats and Other Musical Road Map Signs',
  ),
  sjDynamics: sj('03%3A_Notation_-_Style/3.01%3A_Dynamics_and_Accents', 'Dynamics and Accents'),
  sjArticulation: sj('03%3A_Notation_-_Style/3.02%3A_Articulation', 'Articulation'),
  omtRhythm: omt('1.08%3A_Notating_Rhythm', 'Notating Rhythm'),
  omtSimple: omt('1.09%3A_Simple_Meter_and_Time_Signatures', 'Simple Meter and Time Signatures'),
  omtCompound: omt(
    '1.10%3A_Compound_Meter_and_Time_Signatures',
    'Compound Meter and Time Signatures',
  ),
  omtRhythmOther: omt('1.11%3A_Other_Rhythmic_Essentials', 'Other Rhythmic Essentials'),
  sjDuration: sj(
    '02%3A_Notation_-_Time/2.01%3A_Duration_-_Note_Lengths_in_Written_Music',
    'Duration: Note Lengths in Written Music',
  ),
  sjRests: sj('02%3A_Notation_-_Time/2.02%3A_Duration-_Rest_Length', 'Duration: Rest Length'),
  sjTimeSig: sj('02%3A_Notation_-_Time/2.03%3A_Time_Signature', 'Time Signature'),
  sjMeter: sj('02%3A_Notation_-_Time/2.04%3A_Meter', 'Meter'),
  sjPickup: sj(
    '02%3A_Notation_-_Time/2.05%3A_Pickup_Notes_and_Measures',
    'Pickup Notes and Measures',
  ),
  sjSyncopation: sj('02%3A_Notation_-_Time/2.07%3A_Syncopation', 'Syncopation'),
  sjDots: sj(
    '02%3A_Notation_-_Time/2.06%3A_Dots_Ties_and_Borrowed_Divisions',
    'Dots, Ties, and Borrowed Divisions',
  ),
  mountRhythm: mount(
    '01%3A_Fundamentals/1.01%3A_Introduction_to_Rhythm_and_Meter',
    'Introduction to Rhythm and Meter',
  ),
  mountDivision: mount('01%3A_Fundamentals/1.02%3A_Beat_Division', 'Beat Division'),
  mountSimple: mount('01%3A_Fundamentals/1.03%3A_Simple_Meters', 'Simple Meters'),
  mountCompound: mount('01%3A_Fundamentals/1.04%3A_Compound_Meters', 'Compound Meters'),
  mt21cDuration: mt21c('fsm/fsm08.html', 'Duration, Rhythm & Meter'),
  mt21cRhythmNotation: mt21c('not/not02.html', 'Rhythmic Notation'),
  mt21cMeterNotation: mt21c('not/not03.html', 'Meter Notation'),
  mt21cBeatPatterns: mt21c('beg/beg01.html', 'Meters & Beat Patterns'),
  mt21cTriads: mt21c('ftt/ftt05.html', 'Triads & Inversions'),
  mt21cSevenths: mt21c('ftt/ftt06.html', 'Seventh Chords & Extended Harmonies'),
  mt21cAnalysis: mt21c('ftt/ftt07.html', 'Harmonic Analysis'),
};

/** Further reading by topic. Lessons pick one topic (curriculum.ts). Order: open sources first. */
export const READING = {
  pitch: [P.omtKeyboard, P.sjStaff, P.mountPitch, P.mt21cNotation],
  notation: [P.omtNotation, P.omtClefs, P.sjStaff, P.sjClef, P.mountPitch, P.mt21cNotation],
  registers: [P.omtAspn, P.sjOctaves, P.mountPitch, P.mt21cNotation],
  accidentals: [P.omtSteps, P.sjAccidentals, P.mountPitch, P.mt21cNotation],
  enharmonics: [P.omtSteps, P.sjEnharmonic, P.mountPitch, P.mt21c12tet],
  steps: [P.omtSteps, P.sjSteps, P.mountMajor, P.mt21c12tet],
  majorScale: [P.omtMajor, P.sjMajor, P.mountMajor, P.mt21cMajor],
  majorKeys: [
    P.omtMajor,
    P.sjMajor,
    P.sjKeySig,
    P.sjCircle,
    P.mountMajorKeys,
    P.mountCircle,
    P.mt21cMajor,
  ],
  minorScales: [P.omtMinor, P.sjMinor, P.mountMinor, P.mt21cMinor],
  minorKeys: [P.omtMinor, P.sjKeySig, P.mountMinorKeys, P.mountCircle, P.mt21cMinor],
  degreeNames: [P.omtMajor, P.omtMinor, P.mountMajor, P.mt21cMajor],
  timeSignatures: [P.omtSimple, P.sjTimeSig, P.mountRhythm, P.mt21cMeterNotation],
  noteValues: [P.omtRhythm, P.sjDuration, P.sjRests, P.mountRhythm, P.mt21cRhythmNotation],
  dotsTies: [P.omtRhythm, P.sjDots, P.mountRhythm, P.mt21cRhythmNotation],
  meter: [
    P.omtSimple,
    P.omtCompound,
    P.sjMeter,
    P.sjPickup,
    P.mountDivision,
    P.mountSimple,
    P.mountCompound,
    P.mt21cDuration,
    P.mt21cBeatPatterns,
  ],
  tuplets: [P.omtRhythmOther, P.sjDots, P.mountCompound, P.mt21cRhythmNotation],
  rhythmNotation: [
    P.omtRhythm,
    P.omtRhythmOther,
    P.sjSyncopation,
    P.mt21cRhythmNotation,
    P.mt21cMeterNotation,
  ],
  performanceMarkings: [P.omtOther, P.sjTempo, P.sjRepeats, P.sjDynamics, P.sjArticulation],
  intervals: [P.omtIntervals, P.sjInterval, P.mountIntervals, P.mt21cIntervals],
  triads: [P.omtTriads, P.sjTriads, P.sjNamingTriads, P.mountTriads, P.mt21cTriads],
  chordSymbols: [P.omtTriads, P.sjBeyondTriads, P.mountTriads, P.mt21cTriads],
  inversions: [P.omtFigures, P.sjTriads, P.mountTriads, P.mt21cTriads],
  sus: [P.sjBeyondTriads, P.mt21cSevenths],
  romanNumerals: [P.omtRoman, P.sjAnalysis, P.mountTriads, P.mt21cAnalysis],
  cadences: [P.omtCadences, P.sjCadence, P.mountCadences, P.mt21cAnalysis],
  sevenths: [P.omtSevenths, P.omtFigures, P.sjBeyondTriads, P.mountSevenths, P.mt21cSevenths],
  romanSevenths: [P.omtSevenths, P.omtRoman, P.mountSevenths, P.mt21cAnalysis],
  circleProgression: [P.omtPhraseModel, P.mountSequences, P.mountFunction, P.mt21cMajorHarmony],
  harmonicFunction: [
    P.omtCadences,
    P.omtPredominants,
    P.omtPhraseModel,
    P.mountFunction,
    P.mountPredominant,
    P.mt21cAnalysis,
  ],
  popProgressions: [
    omtPop('7.09%3A_Four-Chord_Schemas', 'Four-Chord Schemas'),
    omtPop('7.10%3A_Classical_Schemas_(in_a_Pop_Context)', 'Classical Schemas (in a Pop Context)'),
    P.omtPhraseModel,
    P.mountMixture,
    P.mountFunction,
    P.mt21cMajorHarmony,
  ],
  figuredBass: [P.omtFigures, P.mountFiguredBass, P.mt21cTriads],
  sixFour: [P.omtCadentialSixFour, P.omtSixFours, P.mountFiguredBass, P.mt21cTriads],
  secondaryDominants: [P.omtTonicization, P.mountApplied, P.mt21cChromatic],
  secondaryDiminished: [
    P.omtTonicization,
    P.mountApplied,
    P.mountFullyDiminished,
    P.mt21cChromatic,
  ],
  mixture: [P.omtMixture, P.mountMixture, P.mt21cChromatic],
  neapolitan: [P.omtNeapolitan, P.mountNeapolitan, P.mt21cChromatic],
  augmentedSixths: [P.omtAugmentedSixths, P.mountAugmentedSixths, P.mt21cChromatic],
  modulation: [P.omtModulation, P.mountModulation, P.mt21cChromatic],
  chromaticModulation: [P.omtChromaticModulation, P.mountModulation, P.mt21cChromatic],
  enharmonicModulation: [
    P.omtChromaticModulation,
    P.omtDiminishedSevenths,
    P.mountModulation,
    P.mt21cChromatic,
  ],
  partWriting: [P.omtRoman, P.omtPredominants, P.mt21cMajorHarmony],
  sixFourVoiceLeading: [P.omtCadentialSixFour, P.omtSixFours, P.omtRoman, P.mt21cMajorHarmony],
  seventhsVoiceLeading: [P.omtV7, P.omtPredominantSevenths, P.omtSevenths, P.mt21cMajorHarmony],
  nctVoiceLeading: [P.omtEmbellishing, P.mountNonharmonic, P.omtRoman],
  speciesCounterpoint: [
    omtCp('2.01%3A_Introduction_to_Species_Counterpoint', 'Introduction to Species Counterpoint'),
    omtCp('2.07%3A_Gradus_ad_Parnassum_Exercises', 'Gradus ad Parnassum Exercises'),
  ],
  firstSpecies: [omtCp('2.02%3A_First-Species_Counterpoint', 'First-Species Counterpoint')],
  secondSpecies: [omtCp('2.03%3A_Second-Species_Counterpoint', 'Second-Species Counterpoint')],
  thirdSpecies: [omtCp('2.04%3A_Third-Species_Counterpoint', 'Third-Species Counterpoint')],
  fourthSpecies: [omtCp('2.05%3A_Fourth-Species_Counterpoint', 'Fourth-Species Counterpoint')],
  fifthSpecies: [
    omtCp('2.06%3A_Fifth-Species_Counterpoint', 'Fifth-Species Counterpoint'),
    omtCp('2.08%3A_16th-Century_Contrapuntal_Style', '16th-Century Contrapuntal Style'),
  ],
  // Imitation, the invention's way of passing a theme between voices, and the fugal exposition it resembles.
  inventionExpositions: [
    omtCp('2.08%3A_16th-Century_Contrapuntal_Style', '16th-Century Contrapuntal Style'),
    omtCp('2.09%3A_High_Baroque_Fugal_Exposition', 'High Baroque Fugal Exposition'),
  ],
  fugueAnalysis: [omtCp('2.09%3A_High_Baroque_Fugal_Exposition', 'High Baroque Fugal Exposition')],
  // Non-chord tones in a melody (ch. 10): OMT's embellishing tones, with Mount's nonharmonic tones.
  nonChordTones: [P.omtEmbellishing, P.mountNonharmonic],
  // Motives, alterations and fragments (ch. 11.1–11.3); phrases and subphrases (11.4–11.5).
  motives: [
    omtForm(
      '3.01%3A_Foundational_Concepts_for_Phrase-Level_Forms',
      'Foundational Concepts for Phrase-Level Forms',
    ),
  ],
  phrases: [
    omtForm(
      '3.01%3A_Foundational_Concepts_for_Phrase-Level_Forms',
      'Foundational Concepts for Phrase-Level Forms',
    ),
    omtForm(
      '3.02%3A_The_Phrase_Archetypes_and_Unique_Forms',
      'The Phrase, Archetypes, and Unique Forms',
    ),
  ],
  // Form in popular music (ch. 12, M8b).
  popForm: [
    omtPop(
      '7.04%3A_Introduction_to_Form_in_Popular_Music',
      'Introduction to Form in Popular Music',
    ),
    omtPop('7.05%3A_AABA_Form_and_Strophic_Form', 'AABA Form and Strophic Form'),
    omtPop('7.06%3A_Verse-Chorus_Form', 'Verse-Chorus Form'),
  ],
  blues: [
    omtPop('7.05%3A_AABA_Form_and_Strophic_Form', 'AABA Form and Strophic Form'),
    omtPop('7.08%3A_Blues-Based_Schemas', 'Blues-Based Schemas'),
  ],
  // Phrases in combination (ch. 13, M8b).
  sentences: [
    omtForm(
      '3.02%3A_The_Phrase_Archetypes_and_Unique_Forms',
      'The Phrase, Archetypes, and Unique Forms',
    ),
    omtForm('3.03%3A_Hybrid_Phrase-Level_Forms', 'Hybrid Phrase-Level Forms'),
    mount('04%3A_Form/4.01%3A_Sentences_and_Periods', 'Sentences and Periods'),
  ],
  periods: [
    omtForm(
      '3.02%3A_The_Phrase_Archetypes_and_Unique_Forms',
      'The Phrase, Archetypes, and Unique Forms',
    ),
    mount(
      '02%3A_Diatonic_Polyphony_and_Functional_Harmony/2.12%3A_Phrases_Cadences_and_Harmonic_Function',
      'Phrases, Cadences, and Harmonic Function',
    ),
    mount('04%3A_Form/4.01%3A_Sentences_and_Periods', 'Sentences and Periods'),
  ],
  // Accompaniment textures and contrast (ch. 14–15, M8c).
  texture: [
    omtPop('7.01%3A_Rhythm_and_Meter_in_Pop_Music', 'Rhythm and Meter in Pop Music'),
    omtPop('7.02%3A_Drumbeats', 'Drumbeats'),
  ],
  contrast: [
    omtForm('3.05%3A_Formal_Sections_in_General', 'Formal Sections in General'),
    omtOrchestration(
      '10.01%3A_Core_Principles_of_Orchestration',
      'Core Principles of Orchestration',
    ),
    omtOrchestration('10.02%3A_Subtle_Color_Changes', 'Subtle Color Changes'),
  ],
  // Binary, ternary, sonata and rondo forms (ch. 24–25, M8d).
  binaryTernary: [
    omtForm('3.05%3A_Formal_Sections_in_General', 'Formal Sections in General'),
    omtForm('3.06%3A_Binary_Form', 'Binary Form'),
    omtForm('3.07%3A_Ternary_Form', 'Ternary Form'),
  ],
  sonataRondo: [
    omtForm('3.05%3A_Formal_Sections_in_General', 'Formal Sections in General'),
    omtForm('3.08%3A_Sonata_Form', 'Sonata Form'),
    omtForm('3.09%3A_Rondo', 'Rondo'),
  ],
  // Jazz chords and voicings (ch. 31, M9a).
  jazzChords: [
    omtJazz('6.02%3A_Chord_Symbols', 'Chord Symbols'),
    omtJazz('6.05%3A_Embellishing_Chords', 'Embellishing Chords'),
  ],
  jazzVoicings: [
    omtJazz('6.03%3A_Jazz_Voicings', 'Jazz Voicings'),
    omtJazz('6.04%3A_iiVI', 'ii–V–I'),
  ],
  // Jazz progressions and scales (ch. 31, M9b).
  jazzProgressions: [
    omtJazz('6.04%3A_iiVI', 'ii–V–I'),
    omtJazz('6.06%3A_Substitutions', 'Substitutions'),
    omtJazz('6.08%3A_Blues_Harmony', 'Blues Harmony'),
  ],
  jazzScales: [
    omtJazz('6.07%3A_Chord-Scale_Theory', 'Chord-Scale Theory'),
    omtJazz('6.09%3A_Blues_Melodies_and_the_Blues_Scale', 'Blues Melodies and the Blues Scale'),
  ],
  // Impressionism and extended tonality (ch. 32, M9b).
  impressionism: [
    omt20th('8.08%3A_Diatonic_Modes', 'Diatonic Modes'),
    omt20th(
      '8.10%3A_Analyzing_with_Modes_Scales_and_Collections',
      'Analyzing with Modes, Scales, and Collections',
    ),
  ],
  stackedChords: [omt20th('8.09%3A_Collections', 'Collections')],
  // Set theory (ch. 33, M9c).
  pcIntegers: [
    omt20th('8.02%3A_Pitch_and_Pitch_Class', 'Pitch and Pitch Class'),
    omt20th('8.03%3A_Intervals_in_Integer_Notation', 'Intervals in Integer Notation'),
    omt20th('8.07%3A_Analyzing_with_Set_Theory_(or_not)', 'Analyzing with Set Theory (or not!)'),
  ],
  pcNormalForm: [
    omt20th(
      '8.04%3A_Pitch-Class_Sets_Normal_Order_and_Transformations',
      'Pitch-Class Sets, Normal Order, and Transformations',
    ),
  ],
  pcSetClass: [omt20th('8.05%3A_Set_Class_and_Prime_Form', 'Set Class and Prime Form')],
  pcVector: [omt20th('8.06%3A_Interval-Class_Vectors', 'Interval-Class Vectors')],
  // Serialism and minimalism (ch. 34–35, M9d).
  toneRows: [
    omtTwelveTone('9.01%3A_Basics_of_Twelve-Tone_Theory', 'Basics of Twelve-Tone Theory'),
    omtTwelveTone('9.02%3A_Naming_Conventions_for_Rows', 'Naming Conventions for Rows'),
  ],
  toneRowMatrix: [
    omtTwelveTone('9.02%3A_Naming_Conventions_for_Rows', 'Naming Conventions for Rows'),
  ],
  toneRowProperties: [
    omtTwelveTone('9.03%3A_Row_Properties', 'Row Properties'),
    omtTwelveTone(
      '9.04%3A_Analysis_Examples__Webern_Op._21_and_24',
      'Analysis Examples: Webern Op. 21 and 24',
    ),
  ],
  serialism: [
    omtTwelveTone('9.05%3A_History_and_Context_of_Serialism', 'History and Context of Serialism'),
  ],
  minimalism: [
    omt20th(
      '8.01%3A_Twentieth-Century_Rhythmic_Techniques',
      'Twentieth-Century Rhythmic Techniques',
    ),
  ],
} satisfies Record<string, ReadingLink[]>;

export type ReadingTopic = keyof typeof READING;
