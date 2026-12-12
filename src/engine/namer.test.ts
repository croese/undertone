import { chordQualityName, inversionName, parseChordSymbol } from './chord';
import { formatKey, key } from './key';
import { KeyTracker } from './keyTracker';
import { nameNotes } from './namer';
import { formatPitch } from './pitch';

const C = key('C', 'major');

describe('nameNotes (Live Namer)', () => {
  it('handles nothing held', () => {
    expect(nameNotes([], C)).toEqual({ kind: 'empty' });
  });

  it('names one note with its scale degree', () => {
    const r = nameNotes([67], C);
    expect(r).toMatchObject({ kind: 'note', degree: 'dominant' });
    expect(nameNotes([66], C)).toMatchObject({ kind: 'note', degree: null });
  });

  it('names intervals, with the simple form for compounds', () => {
    expect(nameNotes([60, 63], C)).toMatchObject({
      kind: 'interval',
      name: 'm3',
      longName: 'minor 3rd',
      simple: null,
    });
    expect(nameNotes([60, 76], C)).toMatchObject({ kind: 'interval', name: 'M10', simple: 'M3' });
    // In E major the same two keys are C♯–D♯, a major 2nd.
    expect(nameNotes([61, 63], key('E', 'major'))).toMatchObject({ kind: 'interval', name: 'M2' });
    expect(nameNotes([60, 72], C)).toMatchObject({ kind: 'interval', name: 'P8', simple: null });
  });

  it('M1 acceptance: E♭–G–B♭ in B♭ major shows "E♭ — IV"', () => {
    const r = nameNotes([63, 67, 70], key('B♭', 'major'));
    if (r.kind !== 'chord') throw new Error('expected a chord');
    expect(`${r.best.chord.symbol} — ${r.best.roman?.text ?? ''}`).toBe('E♭ — IV');
    expect(r.best.qualityName).toBe('major triad');
    expect(r.best.inversionName).toBe('root position');
  });

  it('M1 acceptance: in g♯ minor the same keys are spelled with D♯', () => {
    const r = nameNotes([63, 67, 70], key('g♯', 'minor'));
    if (r.kind !== 'chord') throw new Error('expected a chord');
    expect(r.pitches.map(formatPitch)).toEqual(['D♯4', 'F𝄪4', 'A♯4']);
    expect(r.best.roman?.text).toBe('V');
  });

  it('lists alternative readings', () => {
    const r = nameNotes([60, 62, 67], C);
    if (r.kind !== 'chord') throw new Error('expected a chord');
    expect(r.best.chord.symbol).toBe('Csus2');
    expect(r.best.roman).toBeNull();
    expect(r.alternatives.map((a) => a.chord.symbol)).toEqual(['Gsus4/C']);
  });

  it('shows other note groups as plain notes', () => {
    expect(nameNotes([60, 61, 62], C).kind).toBe('notes');
    expect(nameNotes([60, 64, 72], C).kind).toBe('notes');
  });
});

describe('chord words', () => {
  it('names qualities and inversions', () => {
    expect(chordQualityName('hdim7')).toBe('half-diminished seventh');
    expect(inversionName(parseChordSymbol('G7/F'))).toBe('third inversion (7th in the bass)');
    expect(inversionName(parseChordSymbol('C/E'))).toBe('first inversion (3rd in the bass)');
    expect(inversionName(parseChordSymbol('Csus4/F'))).toBe('first inversion (4th in the bass)');
    expect(inversionName(parseChordSymbol('Csus2/D'))).toBe('first inversion (2nd in the bass)');
    expect(inversionName(parseChordSymbol('C6/A'))).toBe('third inversion (6th in the bass)');
    expect(chordQualityName('maj6')).toBe('major sixth (added sixth)');
  });
});

describe('KeyTracker', () => {
  const play = (t: KeyTracker, notes: number[], start: number, step = 300) =>
    notes.map((n, i) => t.add(n, start + i * step)).at(-1) ?? null;
  const cMajor = [60, 64, 67, 65, 69, 72, 67, 71, 74, 60, 64, 67];
  const fSharpMajor = [66, 70, 73, 71, 75, 78, 73, 77, 80, 66, 70, 73];

  it('waits for a few notes, then guesses', () => {
    const t = new KeyTracker();
    expect(t.add(60, 0)).toBeNull();
    const k = play(t, cMajor, 100);
    expect(k && formatKey(k)).toBe('C major');
    expect(t.key && formatKey(t.key)).toBe('C major');
  });

  it('follows a modulation after older notes fade, but not instantly', () => {
    const t = new KeyTracker({ halfLife: 5 });
    play(t, cMajor, 0);
    // One F♯ major arpeggio straight away isn't enough to flip…
    t.add(66, 4000);
    expect(t.key && formatKey(t.key)).toBe('C major');
    // …a phrase in F♯ after the C major has faded is.
    const k = play(t, [...fSharpMajor, ...fSharpMajor], 30_000);
    expect(k && formatKey(k)).toBe('F♯ major');
  });

  it('resets', () => {
    const t = new KeyTracker();
    play(t, cMajor, 0);
    t.reset();
    expect(t.key).toBeNull();
  });

  it('stays unsure for ambiguous input', () => {
    const t = new KeyTracker({ minNotes: 1, minScore: 0.9 });
    expect(play(t, [60, 61, 62, 63, 64, 65], 0)).toBeNull();
  });
});
