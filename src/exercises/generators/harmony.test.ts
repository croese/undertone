import { makeChord, parseChordSymbol } from '../../engine/chord';
import { key, signatureCount } from '../../engine/key';
import { formatPitch, parsePitch, pitchToMidi } from '../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../engine/roman';
import { createRng } from '../framework/rng';
import {
  type ChordTarget,
  checkChord,
  checkPlayedChord,
  chordInWords,
  explainQuality,
  keyCadence,
  placeChord,
  randomKey,
  romanLabel,
  romanSpoken,
  tonicOctave,
  voiceOne,
} from './harmony';

const target = (symbol: string, extra: Partial<ChordTarget> = {}): ChordTarget => {
  const chord = parseChordSymbol(symbol);
  return {
    chord,
    voicing: placeChord(chord, 'treble'),
    clef: 'treble',
    name: chordInWords(chord),
    hint: 'Hint.',
    ...extra,
  };
};
const ps = (text: string) => text.split(' ').map(parsePitch);

describe('harmony helpers', () => {
  it('picks keys within the signature limit', () => {
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) {
      const k = randomKey(rng, ['major', 'minor'], 2);
      expect(Math.abs(signatureCount(k))).toBeLessThanOrEqual(2);
    }
  });

  it('plays I–IV–V–I in four voices to set up a key', () => {
    const cadence = keyCadence(key('G', 'major'));
    expect(cadence).toHaveLength(4);
    expect(cadence.every((c) => c.length === 4)).toBe(true);
    // Bass G, C, D, G (pitch classes 7, 0, 2, 7).
    expect(cadence.map((c) => (c[0] as number) % 12)).toEqual([7, 0, 2, 7]);
    expect(tonicOctave(key('C', 'major'))).toBe(4);
    expect(tonicOctave(key('A', 'major'))).toBe(3);
    expect(voiceOne(diatonicChord(key('C', 'major'), 5))).toHaveLength(4);
  });

  it('labels Roman numerals with stacked figures, and says them for screen readers', () => {
    const d = key('D', 'major');
    const label = (deg: number, seventh: boolean, inv: number) => {
      const a = romanNumeral(diatonicChord(d, deg, seventh, inv), d);
      return a ? [romanLabel(a), romanSpoken(a)] : [];
    };
    expect(label(5, true, 1)).toEqual(['V⁶₅', 'V 6 5']);
    expect(label(7, false, 1)).toEqual(['vii°⁶', 'vii diminished 6']);
    expect(label(1, true, 0)).toEqual(['IM⁷', 'I major 7']);
    expect(label(7, true, 3)).toEqual(['viiø⁴₂', 'vii half-diminished 4 2']);
  });

  it('explains qualities as stacked thirds and names chords in words', () => {
    expect(explainQuality(parseChordSymbol('F#°'))).toBe(
      'F♯–A–C is a diminished triad: minor 3rd + minor 3rd.',
    );
    expect(explainQuality(parseChordSymbol('G7'))).toBe(
      'G–B–D–F is a dominant seventh (major-minor): major 3rd + minor 3rd + minor 3rd, with a minor 7th from root to 7th.',
    );
    expect(chordInWords(makeChord({ letter: 'E', accidental: -1 }, 'dom7', 1))).toBe(
      'an E♭ dominant 7th, first inversion',
    );
    expect(chordInWords(parseChordSymbol('Dm'))).toBe('a D minor triad');
  });

  it('places chords on the staff around the middle line', () => {
    const notes = placeChord(parseChordSymbol('C'), 'bass').map(formatPitch);
    expect(notes).toEqual(['C3', 'E3', 'G3']);
    expect(placeChord(parseChordSymbol('C/E'), 'treble').map(formatPitch)).toEqual([
      'E4',
      'G4',
      'C5',
    ]);
  });
});

describe('checking chords', () => {
  it('accepts the notes in any voicing with the right bass', () => {
    const t = target('Dm/F');
    expect(checkChord(t, ps('F3 A3 D4 F4'), true).correct).toBe(true);
    const r = checkChord(t, ps('F4 A4 D5'), true);
    expect(r.feedback.message).toBe(
      'Yes: a D minor triad, first inversion is D F A, with F in the bass.',
    );
    expect(checkPlayedChord(t, [53, 57, 62]).correct).toBe(true);
  });

  it('explains spelling, wrong and missing notes, and the bass', () => {
    const t = target('D');
    expect(checkChord(t, ps('D4 Gb4 A4'), true).feedback.message).toMatch(
      /^G♭ sounds right, but this chord spells it F♯: its notes are D F♯ A/,
    );
    const wrong = checkChord(t, ps('D4 F4 A4'), true);
    expect(wrong.feedback.message).toMatch(/^F4 isn't part of a D major triad; it needs F♯\./);
    expect(wrong.confusion).toEqual({ topic: 'chord:maj', expected: 'D', given: 'Dm' });
    expect(wrong.feedback.given?.columns[0]?.notes.map((n) => n.mark)).toEqual([
      'correct',
      'wrong',
      'correct',
    ]);
    expect(checkChord(t, ps('D4 A4'), true).feedback.message).toMatch(
      /^A D major triad also needs F♯\./,
    );
    const inverted = checkChord(t, ps('F#3 A3 D4'), true);
    expect(inverted.feedback.message).toBe(
      "All the right notes, but F♯ is in the bass: that's first inversion (3rd in the bass). A D major triad needs D in the bass (root position).",
    );
    expect(inverted.confusion?.topic).toBe('inversion');
    expect(checkChord(t, [], true).feedback.message).toBe('Write the chord: D F♯ A. Hint.');
    expect(checkPlayedChord(t, []).feedback.message).toBe('Play the chord: D F♯ A. Hint.');
  });

  it('checks played chords by sound, shown with the chord spelling', () => {
    const t = target('Eb');
    // D♯ played for E♭ is fine on a keyboard.
    expect(checkPlayedChord(t, [63, 67, 70]).correct).toBe(true);
    const r = checkPlayedChord(t, [63, 66, 70]);
    expect(r.correct).toBe(false);
    expect(r.feedback.given?.columns[0]?.notes.map((n) => formatPitch(n.pitch))).toEqual([
      'E♭4',
      'G♭4',
      'B♭4',
    ]);
    expect(r.feedback.audio).toEqual([t.voicing.map(pitchToMidi)]);
  });

  it('keeps a key signature and a context in the feedback', () => {
    const k = key('F', 'major');
    const chord = diatonicChord(k, 5);
    const r = checkChord(
      {
        chord,
        voicing: placeChord(chord, 'treble'),
        clef: 'treble',
        key: k,
        name: 'V',
        hint: '',
        context: [[60]],
      },
      ps('C4 E4 G4'),
      true,
    );
    expect(r.feedback.answer.keySignature).toEqual(k);
    expect(r.feedback.context).toEqual([[60]]);
  });
});
