/** Words for weak spots: topic names, the confused pair, which way round (Weak Spots page, Practice). */
import { durationName, parseRhythm } from '../../../engine/rhythm';
import { beatWord } from '../../../exercises/generators/noteValue';
import type { WeakSpot } from '../../../srs/weakSpots';

const TOPICS: Record<string, string> = {
  enharmonic: 'Enharmonic names',
  marking: 'Performance markings',
  step: 'Half and whole steps',
  interval: 'Intervals',
  intervalSize: 'Interval sizes',
  intervalInversion: 'Inverting intervals',
  chordQuality: 'Chord qualities',
  chordRoot: 'Finding the root',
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

/** Note values written in the rhythm text format: "q~ 8" → "quarter tied to eighth", "3[8 8 8]" → "eighth-note triplet". */
function rhythmWords(text: string): string {
  const events = parseRhythm(text);
  const names = events.map((e) => durationName({ ...e.duration, tuplet: undefined }, e.rest));
  const [first = text] = names;
  const actual = events[0]?.duration.tuplet?.actual;
  if (actual) return `${first.replace(' note', '-note')} ${actual === 3 ? 'triplet' : 'duplet'}`;
  return names.length > 1 ? names.map((n) => n.replace(' note', '')).join(' tied to ') : first;
}

/**
 * One side of a weak spot, in words. Most topics log words already; three `noteValue` ones log rhythm text and numbers.
 * They're put into words here, not when they're logged, so that mistakes saved earlier read well and keep their keys.
 */
function answerLabel(topic: string, answer: string): string {
  try {
    if (topic === 'noteValue-sum' || topic === 'noteValue-tuplet') return rhythmWords(answer);
    if (topic === 'noteValue-beats') {
      const [note = '', signature] = answer.split(' in ');
      return signature ? `${rhythmWords(note)} in ${signature}` : beatWord(Number(answer));
    }
  } catch {
    // Not in the format expected (a weak-spot key from an edited URL): show it as it is.
  }
  return answer;
}

/** "M3 / m3", "quarter tied to quarter / quarter note". */
export function pairLabel(spot: Pick<WeakSpot, 'topic' | 'pair'>): string {
  return spot.pair.map((answer) => answerLabel(spot.topic, answer)).join(' / ');
}

/** "m6 answered as M6 ×3, M6 as m6". */
export function directionsText(spot: Pick<WeakSpot, 'topic' | 'directions'>): string {
  return spot.directions
    .map(
      (d, i) =>
        `${answerLabel(spot.topic, d.expected)} ${i === 0 ? 'answered as' : 'as'} ${answerLabel(spot.topic, d.given)}${d.count > 1 ? ` ×${String(d.count)}` : ''}`,
    )
    .join(', ');
}
