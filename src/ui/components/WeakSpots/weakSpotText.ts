/** Words for weak spots: topic names, the confused pair, which way round (Weak Spots page, Practice). */
import type { WeakSpot } from '../../../srs/weakSpots';

const TOPICS: Record<string, string> = {
  enharmonic: 'Enharmonic names',
  marking: 'Performance markings',
  step: 'Half and whole steps',
  interval: 'Intervals',
  chordQuality: 'Chord qualities',
  chordSymbol: 'Chord symbols',
  inversion: 'Inversions',
  cadence: 'Cadences',
  scale: 'Scales',
  keySignature: 'Key signatures',
  keyRelation: 'Relative and parallel keys',
  'roman:major': 'Roman numerals in major keys',
  'roman:minor': 'Roman numerals in minor keys',
  'degree:major': 'Scale degrees in major keys',
  'degree:minor': 'Scale degrees in minor keys',
  'noteValue-name': 'Names of notes and rests',
  'noteValue-rest': 'Rests as long as a note',
  'noteValue-fit': 'How many notes fit in another',
  'noteValue-beats': 'Counting beats',
  'noteValue-sum': 'Ties and dots',
  'noteValue-tuplet': 'Triplets and duplets',
  rhythmNotation: 'Rhythm notation errors',
  rhythmWriting: 'Writing rhythms',
  rhythmDictation: 'Rhythmic dictation',
  melodicDictation: 'Melodic dictation',
  tapping: 'Tapping rhythms',
  function: 'Harmonic function',
  flowchart: 'Completing progressions',
  progression: 'Progressions by ear',
  harmonicDictation: 'Harmonic dictation: numerals',
  bassLine: 'Harmonic dictation: the bass line',
  figures: 'Figured bass',
  sixFour: 'Six-four chords',
  secondary: 'Secondary chords',
  chromatic: 'Borrowed and chromatic chords',
  modulation: 'Modulation',
  partWriting: 'Four-part writing',
  voiceLeadingError: 'Finding voice-leading errors',
  parallelsByEar: 'Hearing parallel 5ths and octaves',
  nctPlacement: 'Adding non-chord tones',
  nctError: 'Finding non-chord-tone errors',
  counterpoint: 'Writing species counterpoint',
  cpError: 'Finding counterpoint errors',
  fugueAnswer: 'Real and tonal answers',
  nct: 'Non-chord tones',
  motive: 'Melodic alterations',
  phraseForm: 'Phrases in combination',
  phraseCadence: 'Cadences in a melody',
  popForm: 'Forms in popular music',
  openClosed: 'Open and closed sections',
  texture: 'Accompaniment patterns',
  contrast: 'Contrast between sections',
  smallForm: 'Binary and ternary forms',
  formContinuity: 'Sectional and continuous forms',
  binaryPrinciple: 'The binary principle',
  largeForm: 'Sonata and rondo forms',
  largeFormKey: 'Keys of themes and episodes',
  jazzChord: 'Jazz chords',
  jazzVoicing: 'Jazz voicings',
  jazzProgression: 'Jazz progressions',
  tritoneSubstitute: 'Tritone substitutes',
  chordScale: 'Jazz scales',
  sonority: 'Planing and stacked chords',
  polychord: 'Polychords',
  setForm: 'Normal and prime form',
  setClass: 'Set classes',
  zRelation: 'Z-related sets',
  setOperation: 'Transposing and inverting sets',
  rowForm: 'Row forms',
  rowNumber: 'Numbering row forms',
  rowWriting: 'Writing row forms',
  process: 'Minimalist processes',
  phaseShift: 'Phase shifts',
};

/** A heading for a logged topic: "interval" → "Intervals", "note:bass" → "Notes in the bass clef". */
export function topicLabel(topic: string): string {
  const known = TOPICS[topic];
  if (known) return known;
  const [kind, detail] = topic.split(':');
  if (kind === 'note' && detail) return `Notes in the ${detail} clef`;
  if (kind === 'scale') return 'Scales';
  if (kind === 'chord') return 'Writing and playing chords';
  return topic;
}

export function pairLabel(spot: Pick<WeakSpot, 'pair'>): string {
  return `${spot.pair[0]} / ${spot.pair[1]}`;
}

/** "m6 taken for M6 ×3, M6 for m6 ×1". */
export function directionsText(spot: Pick<WeakSpot, 'directions'>): string {
  return spot.directions
    .map(
      (d, i) =>
        `${d.expected} ${i === 0 ? 'answered as' : 'as'} ${d.given}${d.count > 1 ? ` ×${String(d.count)}` : ''}`,
    )
    .join(', ');
}
