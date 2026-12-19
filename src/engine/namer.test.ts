import { chordQualityName, inversionName, parseChordSymbol } from './chord';
import { formatKey, key } from './key';
import { KeyTracker } from './keyTracker';
import { nameNotes } from './namer';
import { JAZZ_SUFFIXES, makeJazzChord, NAMER_SUFFIXES, stackJazzChord } from './jazz';
import { formatPitch, mod, pitchClass, pitchToMidi } from './pitch';

const C = key('C', 'major');

describe('nameNotes with jazz chords (M9a)', () => {
  const jazz = (midis: number[]) => nameNotes(midis, C, { jazz: true });
  const symbol = (midis: number[]) => {
    const r = jazz(midis);
    return r.kind === 'jazz'
      ? r.best.chord.symbol
      : r.kind === 'chord'
        ? r.best.chord.symbol
        : r.kind;
  };

  it('is off unless asked for', () => {
    expect(nameNotes([48, 52, 58, 62, 69], C).kind).toBe('notes');
    expect(symbol([48, 52, 58, 62, 69])).toBe('C9(13)');
  });

  it('keeps the ordinary name and numeral of triads and sevenths, in any inversion', () => {
    for (const midis of [
      [60, 64, 67],
      [64, 67, 72],
      [59, 62, 65, 67],
      [60, 64, 70],
      [48, 64, 67, 71],
    ])
      expect(jazz(midis)).toEqual(nameNotes(midis, C));
  });

  it('reads a sixth chord from its bass, and lists a rootless voicing’s readings', () => {
    expect(symbol([60, 64, 67, 69])).toBe('C6');
    const r = jazz([58, 62, 64, 69]);
    expect(r.kind).toBe('jazz');
    if (r.kind === 'jazz') expect(r.alternatives.map((a) => a.chord.symbol)).toContain('C9(13)');
  });

  it('offers only chords with the same notes when the root is in the bass', () => {
    const alternatives = (midis: number[]) => {
      const r = jazz(midis);
      return r.kind === 'jazz' ? r.alternatives.map((a) => a.chord.symbol) : null;
    };
    // C E B♭ D A: C9(13) without its 5th; B♭Δ9(♯11) would need a note left out too.
    expect(alternatives([48, 52, 58, 62, 69])).not.toContain('B♭Δ9(♯11)');
    // The ordinary reading stands for Am7, so it isn't listed twice.
    expect(alternatives([60, 64, 67, 69])).not.toContain('Am7');
  });

  // Every triad and seventh chord: semitones above the root.
  const ORDINARY: [string, number[]][] = [
    ['major', [0, 4, 7]],
    ['minor', [0, 3, 7]],
    ['diminished', [0, 3, 6]],
    ['augmented', [0, 4, 8]],
    ['dominant 7th', [0, 4, 7, 10]],
    ['major 7th', [0, 4, 7, 11]],
    ['minor 7th', [0, 3, 7, 10]],
    ['half-diminished 7th', [0, 3, 6, 10]],
    ['diminished 7th', [0, 3, 6, 9]],
    ['minor–major 7th', [0, 3, 7, 11]],
    ['augmented 7th', [0, 4, 8, 10]],
    ['augmented major 7th', [0, 4, 8, 11]],
  ];
  const keys = [C, key('C', 'minor'), key('E♭', 'major'), key('f♯', 'minor')];

  it.each(ORDINARY)('names a %s chord the same in every inversion, on all 12 roots', (name, up) => {
    const sixth = name === 'minor 7th' ? '6' : name === 'half-diminished 7th' ? 'm6' : null;
    for (const k of keys)
      for (let root = 48; root < 60; root++)
        for (let inversion = 0; inversion < up.length; inversion++) {
          const midis = up.map((n, i) => root + n + (i < inversion ? 12 : 0));
          const plain = nameNotes(midis, k);
          const r = nameNotes(midis, k, { jazz: true });
          if (plain.kind !== 'chord') throw new Error('expected an ordinary chord');
          if (name === 'diminished 7th') {
            // The same name; the °7 on the bass is always somewhere in the list.
            if (r.kind !== 'chord') throw new Error('expected an ordinary chord');
            expect(r.best).toEqual(plain.best);
            const onBass = [r.best, ...r.alternatives].filter((c) => c.chord.inversion === 0);
            expect(onBass).toHaveLength(1);
            expect(onBass[0]?.chord.quality).toBe('dim7');
            continue;
          }
          if (sixth === null || inversion !== 1) {
            expect(r).toEqual(plain);
            continue;
          }
          // The first exception: C–E–G–A is C6, with Am7/C as the other reading.
          if (r.kind !== 'jazz') throw new Error('expected a 6th chord');
          expect(r.best.chord.suffix).toBe(sixth);
          expect(r.best.rootInBass).toBe(true);
          expect(r.ordinary).toEqual(plain.best);
          expect(
            r.alternatives.map((a) => mod(pitchToMidi({ ...a.chord.root, octave: 4 }), 12)),
          ).not.toContain(root % 12);
        }
  });

  it('names a 7(♭5) from its root in the bass, on all 12 roots, with the other a tritone away', () => {
    for (const k of [...keys, key('D', 'major'), key('A♭', 'major'), key('B', 'major')])
      for (let root = 48; root < 60; root++) {
        const up = [0, 4, 6, 10].map((n) => root + n);
        const at = `${formatKey(k)}, root ${String(root)}`;
        const r = nameNotes(up, k, { jazz: true });
        if (r.kind !== 'chord') throw new Error('expected a chord');
        expect(r.best.chord.symbol, at).toMatch(/^[A-G][♯♭]?7\(♭5\)$/);
        expect(pitchClass(r.best.chord.root), at).toBe(root % 12);
        expect(r.pitches.map(pitchToMidi), at).toEqual(up);
        expect(r.alternatives, at).toHaveLength(1);
        const [other] = r.alternatives;
        expect(other?.chord.quality).toBe('dom7b5');
        expect(other && pitchClass(other.chord.root), at).toBe((root + 6) % 12);
        // On its 3rd or 7th it isn't standing on either root: the ordinary reading stays.
        for (const low of [1, 3]) {
          const turned = up.map((m, i) => (i < low ? m + 12 : m));
          expect(nameNotes(turned, k, { jazz: true }), at).toEqual(nameNotes(turned, k));
        }
      }
  });

  it('spells the 7(♭5) and °7 on the bass as the ordinary reading names the bass', () => {
    const names = (midis: number[], k = C) => {
      const r = nameNotes(midis, k, { jazz: true });
      return r.kind === 'chord' ? [r.best, ...r.alternatives].map((c) => c.chord.symbol) : [];
    };
    expect(names([56, 60, 62, 66])).toEqual(['A♭7(♭5)', 'D7(♭5)/A♭']);
    expect(names([48, 52, 54, 58], key('D', 'major'))).toEqual(['C7(♭5)', 'F♯7(♭5)/C']);
    // E, not F♭.
    expect(names([52, 56, 58, 62], key('C', 'minor'))[0]).toBe('E7(♭5)');
    expect(names([48, 51, 54, 57]).slice(0, 2)).toEqual(['D♯°7/C', 'C°7']);
    expect(names([53, 56, 59, 62], key('C', 'minor'))).toEqual(['B°7/F', 'F°7']);
    // Off, nothing changes.
    expect(nameNotes([56, 60, 62, 66], C)).toMatchObject({
      best: { chord: { symbol: 'D7(♭5)/A♭' } },
      alternatives: [],
    });
  });

  it('keeps the names the review asked for', () => {
    const inCMinor = (midis: number[]) => {
      const r = nameNotes(midis, key('C', 'minor'), { jazz: true });
      return r.kind === 'chord' || r.kind === 'jazz' ? r.best.chord.symbol : r.kind;
    };
    expect(inCMinor([51, 55, 60])).toBe('Cm/E♭');
    expect(inCMinor([51, 54, 60])).toBe('C°/E♭');
    expect(inCMinor([53, 56, 59, 62])).toBe('B°7/F');
    expect(inCMinor([51, 55, 58, 60])).toBe('E♭6');
    expect(inCMinor([51, 54, 58, 60])).toBe('E♭m6');
  });

  it('names a chord on its root, for every type beyond sevenths, on all 12 roots', () => {
    // Chords with an ordinary name keep it (7(♭5) and °7 on their roots are tested above); C6 and Cm6 are tested above with the inversions.
    const plain = new Set(['7', 'Δ7', 'm7', 'm7(♭5)', 'mΔ7', 'dim', '°7', 'sus', '7sus', '7(♭5)']);
    for (const s of ['7(♯5)', 'Δ7(♯5)']) plain.add(s);
    for (const s of NAMER_SUFFIXES) {
      if (plain.has(s)) continue;
      const chord = makeJazzChord({ letter: 'C', accidental: 0 }, s);
      for (let pc = 0; pc < 12; pc++) {
        const midis = stackJazzChord(chord, 3).map((p) => pitchToMidi(p) + pc);
        const r = jazz(midis);
        if (r.kind !== 'jazz') throw new Error(`${s} on ${String(pc)}: ${r.kind}`);
        expect(r.best.chord.suffix, `${s} on ${String(pc)}`).toBe(chord.suffix);
        expect(r.best.rootInBass).toBe(true);
      }
    }
    expect(NAMER_SUFFIXES.length).toBeGreaterThan(JAZZ_SUFFIXES.length);
  });

  it('leaves clusters, intervals and single notes alone', () => {
    for (const midis of [[], [60], [60, 64], [60, 61, 62, 63]])
      expect(jazz(midis)).toEqual(nameNotes(midis, C));
  });
});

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
