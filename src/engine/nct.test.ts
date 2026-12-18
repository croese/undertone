import { key } from './key';
import { parseMelody } from './melody';
import { parsePitch, pitchToMidi } from './pitch';
import {
  describeReading,
  harmonyBass,
  harmonySound,
  metricWeight,
  motion,
  outerVoiceFaults,
  type NoteReading,
  parseHarmony,
  prettyNumeral,
  readMelody,
} from './nct';
import { WHOLE } from './rhythm';

const C = key('C', 'major');
const a = key('A', 'minor');

/** Each note's reading as a short word: "CT", the NCT kind, or "?" for unexplained. */
const read = (melody: string, harmony: string, k = C) =>
  readMelody(parseMelody(melody), parseHarmony(harmony, k), k).map((r: NoteReading) =>
    r.kind === 'chordTone'
      ? 'CT'
      : r.kind === 'unexplained'
        ? '?'
        : r.kind === 'rest'
          ? '-'
          : r.kind,
  );
const reading = (melody: string, harmony: string, i: number, k = C) =>
  readMelody(parseMelody(melody), parseHarmony(harmony, k), k)[i];

describe('non-chord tones in a melody (book ch. 10)', () => {
  it('weighs beats: 1, then 3, then 2 and 4, then the "and"s', () => {
    const q = WHOLE / 4;
    expect([0, q, 2 * q, 3 * q, q / 2, q / 4].map(metricWeight)).toEqual([4, 2, 3, 2, 1, 0]);
  });

  it('reads chords as Roman numerals with lengths', () => {
    const spans = parseHarmony('I/h V7/q. I/8', C);
    expect(spans.map((s) => [s.label, s.start, s.end])).toEqual([
      ['I', 0, WHOLE / 2],
      ['V7', WHOLE / 2, (WHOLE * 7) / 8],
      ['I', (WHOLE * 7) / 8, WHOLE],
    ]);
    expect(() => parseHarmony('X/h', C)).toThrow(/Roman/);
    expect(['V7', 'I6/4', 'ii°6', 'V6/5', 'IV', 'V7/V'].map(prettyNumeral)).toEqual([
      'V⁷',
      'I⁶₄',
      'ii°⁶',
      'V⁶₅',
      'IV',
      'V⁷/V',
    ]);
  });

  it('passing tones: unaccented between beats, accented on one, chromatic, and two in a row', () => {
    expect(read('C5/q D5/q E5/h', 'I/w')).toEqual(['CT', 'passing', 'CT']);
    expect(reading('C5/q D5/q E5/h', 'I/w', 1)).toMatchObject({
      accented: false,
      chromatic: false,
    });
    // On beat 3 over a new chord, resolving on beat 4: accented.
    expect(reading('E5/h D5/q C5/q', 'I/h vi/h', 1)).toMatchObject({
      kind: 'passing',
      accented: true,
    });
    expect(reading('C5/q C♯5/q D5/h', 'I/h ii/h', 1)).toMatchObject({
      kind: 'passing',
      chromatic: true,
    });
    // G down to C through F, E, D over V: two passing tones (the book's §10.2 note).
    expect(read('G5/q F5/8 E5/8 D5/q B4/q', 'V/w')).toEqual([
      'CT',
      'passing',
      'passing',
      'CT',
      'CT',
    ]);
  });

  it('neighbor tones, upper and lower, and the double neighbor', () => {
    expect(read('E5/q F5/q E5/h', 'I/w')).toEqual(['CT', 'neighbor', 'CT']);
    expect(reading('E5/q F5/q E5/h', 'I/w', 1)).toMatchObject({ upper: true });
    expect(reading('E5/q D5/q E5/h', 'I/w', 1)).toMatchObject({ upper: false });
    expect(read('E5/q F5/8 D5/8 E5/h', 'I/w')).toEqual([
      'CT',
      'doubleNeighbor',
      'doubleNeighbor',
      'CT',
    ]);
  });

  it('appoggiatura (accented) and incomplete neighbor (unaccented): reached by leap, left by step', () => {
    // C up a 6th to A on beat 3 over V, down a step to G.
    expect(read('C5/h A5/q G5/q', 'I/h V/h')).toEqual(['CT', 'appoggiatura', 'CT']);
    expect(read('C5/q A5/q G5/h', 'I/h V/h')).toEqual(['CT', 'incompleteNeighbor', 'CT']);
  });

  it('escape tone: reached by step, left by leap the other way', () => {
    // "Home of the brave": the step up and leap down.
    expect(read('B4/q. C5/8 G4/h', 'V/w')).toEqual(['CT', 'escape', 'CT']);
    // A step and a leap the same way fits nothing.
    expect(read('B4/q. C5/8 G5/h', 'V/w')).toEqual(['CT', '?', 'CT']);
  });

  it('anticipation: a note of the next chord, sounded early', () => {
    expect(read('D5/q. C5/8 C5/h', 'V/h I/h')).toEqual(['CT', 'anticipation', 'CT']);
    // The same shape with no new chord after it isn't an anticipation.
    expect(read('D5/q. C5/8 C5/h', 'V/w')).toEqual(['CT', '?', '?']);
  });

  it('suspension (down) with its figure, retardation (up), pedal point (held through)', () => {
    // C held from I into V: a 4th above G, resolving to B, the 3rd.
    expect(read('C5/h~ C5/q B4/q', 'I/h V/h')).toEqual(['CT', 'suspension', 'CT']);
    expect(reading('C5/h~ C5/q B4/q', 'I/h V/h', 1)).toMatchObject({
      figure: '4–3',
      accented: true,
    });
    // 7–6 over a first-inversion chord, 9–8 over root position.
    expect(reading('A4/h~ A4/q G4/q', 'IV/h V6/h', 1)).toMatchObject({ figure: '7–6' });
    expect(reading('D5/h~ D5/q C5/q', 'V/h I/h', 1)).toMatchObject({ figure: '9–8' });
    expect(read('B4/h~ B4/q C5/q', 'V/h I/h')).toEqual(['CT', 'retardation', 'CT']);
    // A bass C held under I – V – I: under V it's a pedal point.
    expect(read('C3/h~ C3/h~ C3/w', 'I/h V/h I/w')).toEqual(['CT', 'pedal', 'CT']);
  });

  it('minor keys: the raised leading tone is in the key, a lowered one is chromatic', () => {
    expect(reading('A4/q G♯4/q A4/h', 'i/w', 1, a)).toMatchObject({
      kind: 'neighbor',
      chromatic: false,
    });
    expect(reading('A4/h~ A4/q G♯4/q', 'i/h V/h', 1, a)).toMatchObject({
      kind: 'suspension',
      figure: '4–3',
    });
  });

  it('a rest breaks the line', () => {
    expect(read('C5/q r/q D5/q C5/q', 'I/w')).toEqual(['CT', '-', '?', 'CT']);
  });

  it('says why', () => {
    const notes = parseMelody('C5/q D5/q E5/h');
    const r = readMelody(notes, parseHarmony('I/w', C), C);
    expect(describeReading(notes, 1, r[1] as NoteReading)).toBe(
      "D5 isn't in the chord: reached by step from C5 and left by step to E5, unaccented, so it's a passing tone.",
    );
    const sus = parseMelody('C5/h~ C5/q B4/q');
    const rs = readMelody(sus, parseHarmony('I/h V/h', C), C);
    expect(describeReading(sus, 1, rs[1] as NoteReading)).toMatch(
      /held or repeated from C5 and left by step to B4, accented, so it's a suspension \(4–3\)/,
    );
  });

  it('judges motion by letter and by sound: a diminished 2nd or 3rd is odd', () => {
    const m = (x: string, y: string) => motion(parsePitch(x), parsePitch(y));
    expect(m('B♭4', 'A♯4')).toBe('odd');
    expect(m('B4', 'C♭5')).toBe('odd');
    expect(m('C♯5', 'E♭5')).toBe('odd');
    expect(m('C5', 'C♯5')).toBe('step');
    expect(m('C5', 'D5')).toBe('step');
    expect(m('C5', 'E5')).toBe('leap');
    // An augmented 2nd is written as a step but sounds like a minor 3rd: odd too.
    expect(m('F4', 'G♯4')).toBe('odd');
    expect(m('A♭4', 'B4')).toBe('odd');
    expect(m('F4', 'B4')).toBe('leap');
    const notes = parseMelody('F4/q G♯4/q A4/h');
    const rs = readMelody(notes, parseHarmony('i/w', a), a);
    expect(rs[1]?.kind).toBe('unexplained');
    expect(describeReading(notes, 1, rs[1] as NoteReading)).toMatch(
      /reached by an augmented 2nd from F4 and left by step to A4/,
    );
  });

  it('never calls a note on an "and" accented: a double neighbour’s sixteenths', () => {
    const k = C;
    const notes = parseMelody('E5/8 F5/16 D5/16 E5/q G5/h C5/w');
    const rs = readMelody(notes, parseHarmony('I/w I/w', k), k);
    expect(rs[1]).toMatchObject({ kind: 'doubleNeighbor', accented: false });
    expect(rs[2]).toMatchObject({ kind: 'doubleNeighbor', accented: false });
    expect(describeReading(notes, 1, rs[1] as NoteReading)).toMatch(/unaccented/);
  });

  it('keeps the accompaniment between the bass (and C3) and the melody', () => {
    const spans = parseHarmony('I/h IV/h V/h I/h', C);
    // A low melody: the chord must stay under it, and never below C3 even over a low bass.
    const melody = parseMelody('E4/q F4/q A4/q F4/q D4/q G4/q E4/h');
    const bass = parseMelody('C2/h F2/h G2/h C2/h');
    const sound = harmonySound(spans, 1, { bass, melody, key: C });
    // The lowest melody note under each chord: E4, F4, D4, E4.
    const lowest = [64, 65, 62, 64];
    sound.forEach((chord, i) => {
      expect(chord.midis.length).toBeGreaterThan(0);
      for (const m of chord.midis) {
        expect(m).toBeGreaterThanOrEqual(48);
        expect(m).toBeLessThan(lowest[i] ?? 0);
      }
    });
  });

  it('moves the bass down an octave when a low melody leaves the chord no room', () => {
    const D = key('D', 'major');
    const spans = parseHarmony('I/h IV/h V/h I/h', D);
    const melody = parseMelody('F♯4/q E4/q D4/q F♯4/q E4/q C♯4/q D4/h');
    const plain = harmonyBass(spans);
    const fitted = harmonyBass(spans, { melody, key: D });
    // Over the plain bass at least one chord has fewer than two notes; over the fitted one, none.
    expect(
      harmonySound(spans, 1, { bass: plain, melody, key: D }).some((c) => c.midis.length < 2),
    ).toBe(true);
    const sound = harmonySound(spans, 1, { bass: fitted, melody, key: D });
    expect(sound.every((c) => c.midis.length >= 2)).toBe(true);
    expect(fitted.every((n) => n.pitch && pitchToMidi(n.pitch) >= 36)).toBe(true);
  });

  it('voices the accompaniment above the bass, and leaves out a suspension’s resolution', () => {
    const spans = parseHarmony('V/h i/h', a);
    const bass = parseMelody('E3/h A3/h');
    const sound = harmonySound(spans, 1, { bass });
    for (const [i, chord] of sound.entries()) {
      const low = pitchToMidi(bass[i]?.pitch ?? parsePitch('C0'));
      expect(Math.min(...chord.midis)).toBeGreaterThan(low);
    }
    // A 4–3 over V in C: the 3rd (B) waits for the melody.
    const sus = parseHarmony('I/h V/h', C);
    const melody = parseMelody('E5/q C5/q~ C5/q B4/q');
    const v = harmonySound(sus, 1, { melody, key: C })[1];
    expect(v?.midis.some((m) => m % 12 === 11)).toBe(false);
    expect(harmonySound(sus, 1)[1]?.midis.some((m) => m % 12 === 11)).toBe(true);
  });

  it('finds parallels with the bass, an unresolved leading tone and melodic 7ths', () => {
    const spans = parseHarmony('I/h IV/h V/h I/h', C);
    const bass = harmonyBass(spans);
    const faults = (m: string) => outerVoiceFaults(parseMelody(m), bass, spans, C);
    expect(faults('E5/h F5/h G5/h E5/h').join(' ')).toMatch(/Parallel octaves from IV to V/);
    expect(faults('E5/h F5/h D5/h C5/h')).toEqual([]);
    expect(faults('E5/h F5/h B4/h G4/h').join(' ')).toMatch(/leading tone B4/);
    expect(faults('E5/h C5/q D5/q B4/q C5/q E5/q F4/q').join(' ')).toMatch(/melodic 7th/);
  });
});
