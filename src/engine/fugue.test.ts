import { EXPOSITION_HARMONY, fugueAnswer, inventionExposition, realAnswer } from './fugue';
import {
  melodyClef,
  melodySound,
  melodyStaffLine,
  formatMelody,
  melodyTicks,
  parseMelody,
} from './melody';
import { key } from './key';
import { formatPitch, type Pitch } from './pitch';
import { WHOLE } from './rhythm';

const pitches = (notes: readonly { pitch: Pitch | null }[]) =>
  notes.map((n) => (n.pitch ? formatPitch(n.pitch) : 'r')).join(' ');

describe('melodies as text', () => {
  it('reads pitches with note values, dots, rests and ties, and writes them back', () => {
    const text = 'r/16 C5/16 D5/8. E5/q~ E5/8 G4/h';
    const m = parseMelody(text);
    expect(m).toHaveLength(6);
    expect(m[0]).toEqual({ pitch: null, duration: { value: '16', dots: 0 } });
    expect(m[2]?.duration).toEqual({ value: '8', dots: 1 });
    expect(m[3]?.tie).toBe(true);
    expect(formatMelody(m)).toBe(text);
    expect(melodyTicks(m)).toBe(
      (WHOLE / 16) * 2 + (WHOLE / 8) * 1.5 + WHOLE / 4 + WHOLE / 8 + WHOLE / 2,
    );
  });

  it('rejects a token it can’t read', () => {
    expect(() => parseMelody('C5/7')).toThrow();
    expect(() => parseMelody('C5')).toThrow();
  });
});

describe('fugal answers (book §30.8)', () => {
  const C = key('C', 'major');
  const c = key('C', 'minor');

  it('answers a subject without 5̂ in its head with a real answer, a 5th up', () => {
    const s = parseMelody('C4/q D4/q E4/q F4/8 G4/8');
    const a = fugueAnswer(s, C);
    expect(a.tonal).toBe(false);
    expect(a.changed).toEqual([]);
    expect(pitches(a.notes)).toBe('G4 A4 B4 C5 D5');
    expect(a.notes.map((n) => n.duration)).toEqual(s.map((n) => n.duration));
    expect(pitches(realAnswer(s))).toBe('G4 A4 B4 C5 D5');
  });

  it('answers 5̂ in the head with 1̂: a tonal answer', () => {
    // 1̂–5̂ at the start: the answer goes 5̂–1̂, not 5̂–2̂, then on in the dominant.
    const s = parseMelody('C5/8 G4/8 A4/8 B4/8 C5/q');
    const a = fugueAnswer(s, C);
    expect(a.tonal).toBe(true);
    expect(a.head).toBe(2);
    expect(a.changed).toEqual([1]);
    expect(pitches(a.notes)).toBe('G5 C5 E5 F♯5 G5');
    expect(pitches(realAnswer(s))).toBe('G5 D5 E5 F♯5 G5');
  });

  it('answers a subject that starts on 5̂ with one that starts on 1̂', () => {
    const s = parseMelody('G4/q C5/q B4/8 C5/8 D5/q');
    const a = fugueAnswer(s, C);
    expect(a.tonal).toBe(true);
    // The head runs through the neighbour B4 and back to C5, and stops at D5.
    expect(a.head).toBe(4);
    expect(a.changed).toEqual([0]);
    expect(pitches(a.notes)).toBe('C5 G5 F♯5 G5 A5');
  });

  it('keeps the minor key’s notes in the answer: the head of Bach’s C minor fugue (BWV 847)', () => {
    // C–B–C–G after the score's eighth rest: the book's example. The subject falls a 4th to G; the tonal
    // answer falls a 5th to C.
    const s = parseMelody('r/8 C5/16 B4/16 C5/8 G4/8 A♭4/8');
    const a = fugueAnswer(s, c);
    expect(a.tonal).toBe(true);
    expect(a.changed).toEqual([4]);
    expect(pitches(a.notes)).toBe('r G5 F♯5 G5 C5 E♭5');
    expect(pitches(realAnswer(s))).toBe('r G5 F♯5 G5 D5 E♭5');
  });

  it('skips rests: a subject may start after one', () => {
    const s = parseMelody('r/8 G4/8 C5/q D5/q');
    const a = fugueAnswer(s, C);
    expect(a.tonal).toBe(true);
    expect(a.changed).toEqual([1]);
    expect(pitches(a.notes)).toBe('r C5 G5 A5');
  });

  it('leaves a 5̂ after the head alone', () => {
    const s = parseMelody('C5/q D5/q E5/q G5/q');
    expect(fugueAnswer(s, C).tonal).toBe(false);
  });
});

describe('invention expositions (book §30.7)', () => {
  const C = key('C', 'major');
  const a = key('A', 'minor');
  // One bar of 4/4 that lands on 3̂ (E4) on the next downbeat.
  const theme = parseMelody('C4/8 D4/8 E4/8 C4/8 G4/8 F4/8 E4/8 D4/8');
  const landing: Pitch = { letter: 'E', accidental: 0, octave: 4 };
  const bars = (notes: readonly { duration: { value: string } }[]) =>
    melodyTicks(notes as never) / WHOLE;

  it('lays out I–I–V–V–I: theme, bass an octave lower, both a 5th up, then the tonic', () => {
    const x = inventionExposition({ notes: theme, landing }, C, { landing: true, raised: true });
    expect(EXPOSITION_HARMONY).toEqual(['I', 'I', 'V', 'V', 'I']);
    expect(bars(x.upper)).toBe(5);
    expect(bars(x.lower)).toBe(5);
    expect(x.statements.map((s) => [s.bar, s.voice, s.level])).toEqual([
      [0, 'upper', 'tonic'],
      [1, 'lower', 'tonic'],
      [2, 'upper', 'dominant'],
      [3, 'lower', 'dominant'],
    ]);
    // Bar 2: the bass plays the theme an octave lower, while the upper voice holds the landing note, 3̂.
    expect(pitches(x.upper.slice(8, 9))).toBe('E4');
    expect(pitches(x.lower.slice(1, 9))).toBe('C3 D3 E3 C3 G3 F3 E3 D3');
    // Bar 1: the bass holds the tonic.
    expect(pitches(x.lower.slice(0, 1))).toBe('C3');
    // Bar 3: the theme a 5th up, in the key (F stays F).
    expect(pitches(x.upper.slice(9, 17))).toBe('G4 A4 B4 G4 D5 C5 B4 A4');
  });

  it('turns the bass’s landings to 5̂ under V and 1̂ at the end, and ends on a 10th', () => {
    const on = inventionExposition({ notes: theme, landing }, C, { landing: true, raised: true });
    const off = inventionExposition({ notes: theme, landing }, C, { landing: false, raised: true });
    const bassAt = (x: typeof on, bar: number) =>
      x.lower.find((_, i) => melodyTicks(x.lower.slice(0, i)) === bar * WHOLE)?.pitch;
    // Without the adjustment the bass lands on 3̂ under V (bar 3) and on 7̂ under I (bar 5).
    expect(formatPitch(bassAt(off, 2) as Pitch)).toBe('E3');
    expect(formatPitch(bassAt(off, 4) as Pitch)).toBe('B3');
    expect(formatPitch(bassAt(on, 2) as Pitch)).toBe('G3');
    expect(formatPitch(bassAt(on, 4) as Pitch)).toBe('C4');
    expect(on.adjustments.map((x) => [x.bar, x.voice, x.reason])).toEqual([
      [2, 'lower', 'landing'],
      [4, 'lower', 'landing'],
    ]);
    // The last bar: tonic in the bass, 3̂ a 10th above.
    expect(formatPitch(on.upper.at(-1)?.pitch as Pitch)).toBe('E5');
  });

  it('raises 6̂ and 7̂ when a minor theme goes up a 5th', () => {
    // A minor: B (2̂) and C (♭3̂) go up a 5th to F and G; under V they're F♯ and G♯.
    const minor = parseMelody('A4/8 B4/8 C5/8 A4/8 E5/8 D5/8 C5/8 B4/8');
    const land: Pitch = { letter: 'C', accidental: 0, octave: 5 };
    const on = inventionExposition({ notes: minor, landing: land }, a, {
      landing: true,
      raised: true,
    });
    const off = inventionExposition({ notes: minor, landing: land }, a, {
      landing: true,
      raised: false,
    });
    expect(pitches(off.upper.slice(9, 17))).toBe('E5 F5 G5 E5 B5 A5 G5 F5');
    expect(pitches(on.upper.slice(9, 17))).toBe('E5 F♯5 G♯5 E5 B5 A5 G♯5 F♯5');
    expect(on.adjustments.some((x) => x.reason === 'raised' && x.bar === 2)).toBe(true);
    expect(off.adjustments.some((x) => x.reason === 'raised')).toBe(false);
  });
});

describe('melodies on a staff and on the audio clock', () => {
  const m = parseMelody('r/8 C5/8. D5/16 E5/q~ E5/8 G4/8');

  it('makes a staff line with rests, dots, ties and marks', () => {
    const line = melodyStaffLine('Subject', 'treble', m, [undefined, 'expected']);
    expect(line.notes[0]).toEqual({ pitch: null, duration: '8', rest: true });
    expect(line.notes[1]).toMatchObject({ duration: '8', dots: 1, mark: 'expected' });
    expect(line.notes[3]?.tie).toBe(true);
    expect(() => melodyStaffLine('x', 'treble', parseMelody('C5/32'))).toThrow();
  });

  it('picks the clef by register', () => {
    expect(melodyClef(m)).toBe('treble');
    expect(melodyClef(parseMelody('C3/q E3/q'))).toBe('bass');
  });

  it('times the notes, holding a tie', () => {
    // A quarter lasts 1 s: the rest takes 0.5 s, C5 0.75, D5 0.25, E5 held 1.5, G4 0.5.
    expect(melodySound(m, 1)).toEqual([
      { midis: [72], start: 0.5, length: 0.75 },
      { midis: [74], start: 1.25, length: 0.25 },
      { midis: [76], start: 1.5, length: 1.5 },
      { midis: [67], start: 3, length: 0.5 },
    ]);
  });
});
