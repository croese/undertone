import { allKeys, formatKey, key, type KeyContext, keyLabel, parseKeyLabel, sameKey } from './key';
import {
  closelyRelatedKeys,
  isCloselyRelated,
  keyRelation,
  pivotChords,
  pivotModulation,
  pivotText,
} from './modulation';
import { parseProgression, voiceAnalysed } from './progression';

const C = key('C', 'major');
const G = key('G', 'major');
const aMinor = key('A', 'minor');
const names = (keys: ReturnType<typeof key>[]) => keys.map(formatKey);
const pairs = (from: ReturnType<typeof key>, to: ReturnType<typeof key>) =>
  pivotChords(from, to).map((p) => `${p.from.text}=${p.to.text}`);

describe('keyLabel and parseKeyLabel', () => {
  it('writes major keys in upper case and minor in lower case, and reads them back', () => {
    expect(keyLabel(C)).toBe('C:');
    expect(keyLabel(key('F♯', 'minor'))).toBe('f♯:');
    expect(keyLabel(key('E♭', 'major'))).toBe('E♭:');
    for (const k of [...allKeys('major'), ...allKeys('minor')]) {
      const back = parseKeyLabel(keyLabel(k));
      expect(back && sameKey(back, k)).toBe(true);
    }
  });

  it('accepts typed accidentals and rejects what is not a key', () => {
    expect(parseKeyLabel('Bb:')?.tonic).toEqual({ letter: 'B', accidental: -1 });
    expect(parseKeyLabel('f#:')?.mode).toBe('minor');
    expect(parseKeyLabel('bb:')).toMatchObject({ tonic: { letter: 'B', accidental: -1 } });
    expect(parseKeyLabel('H:')).toBeNull();
    expect(parseKeyLabel('V7:')).toBeNull();
  });
});

describe('closely related keys (book §22.3)', () => {
  it('are the keys of the major and minor triads, the tonic left out', () => {
    expect(names(closelyRelatedKeys(C))).toEqual([
      'd minor',
      'e minor',
      'F major',
      'G major',
      'a minor',
    ]);
    // In minor, v and VII come from natural minor.
    expect(names(closelyRelatedKeys(aMinor))).toEqual([
      'C major',
      'd minor',
      'e minor',
      'F major',
      'G major',
    ]);
  });

  it('are five for every key, and the relation goes both ways', () => {
    for (const k of [...allKeys('major'), ...allKeys('minor')]) {
      for (const r of closelyRelatedKeys(k)) {
        expect(isCloselyRelated(k, r)).toBe(true);
        expect(isCloselyRelated(r, k)).toBe(true);
      }
      expect(closelyRelatedKeys(k)).toHaveLength(5);
    }
    expect(isCloselyRelated(C, key('D', 'major'))).toBe(false);
    expect(isCloselyRelated(C, key('C', 'minor'))).toBe(false);
  });
});

describe('keyRelation', () => {
  it('names the new key from the old one', () => {
    expect(keyRelation(C, G)).toEqual({ numeral: 'V', name: 'the dominant' });
    expect(keyRelation(C, key('F', 'major'))).toEqual({ numeral: 'IV', name: 'the subdominant' });
    expect(keyRelation(C, aMinor)).toEqual({ numeral: 'vi', name: 'the relative minor' });
    expect(keyRelation(aMinor, C)).toEqual({ numeral: 'III', name: 'the relative major' });
    expect(keyRelation(C, key('C', 'minor')).name).toBe('the parallel minor');
    expect(keyRelation(C, key('D', 'minor'))).toEqual({ numeral: 'ii', name: 'the supertonic' });
    expect(keyRelation(C, key('E', 'minor'))).toEqual({ numeral: 'iii', name: 'the mediant' });
    expect(keyRelation(aMinor, key('E', 'minor'))).toEqual({
      numeral: 'v',
      name: 'the minor dominant',
    });
    expect(keyRelation(C, key('E♭', 'major'))).toEqual({ numeral: '♭III', name: 'a distant key' });
  });

  it('names a key by its degree, never as a secondary chord (review of M6c)', () => {
    expect(keyRelation(C, key('D', 'major')).numeral).toBe('II');
    expect(keyRelation(aMinor, key('A', 'major'))).toEqual({
      numeral: 'I',
      name: 'the parallel major',
    });
    expect(keyRelation(C, key('D♭', 'major')).numeral).toBe('♭II');
    expect(keyRelation(C, key('E♭', 'minor')).numeral).toBe('♭iii');
    expect(keyRelation(C, key('F♯', 'major')).numeral).toBe('♯IV');
    expect(keyRelation(aMinor, key('G', 'major')).numeral).toBe('VII');
  });

  it('names the mediant, submediant, supertonic and subtonic only for a closely related key', () => {
    const rel = (from: KeyContext, tonic: string, mode: 'major' | 'minor') =>
      keyRelation(from, key(tonic, mode));
    expect(rel(C, 'B', 'major')).toEqual({ numeral: 'VII', name: 'a distant key' });
    expect(rel(C, 'E', 'major')).toEqual({ numeral: 'III', name: 'a distant key' });
    expect(rel(C, 'A', 'major')).toEqual({ numeral: 'VI', name: 'a distant key' });
    expect(rel(aMinor, 'G', 'major')).toEqual({ numeral: 'VII', name: 'the subtonic' });
    expect(rel(aMinor, 'F', 'major')).toEqual({ numeral: 'VI', name: 'the submediant' });
    expect(rel(C, 'E', 'minor')).toEqual({ numeral: 'iii', name: 'the mediant' });
    expect(rel(C, 'G', 'minor')).toEqual({ numeral: 'v', name: 'the minor dominant' });
    expect(rel(aMinor, 'B', 'minor')).toEqual({ numeral: 'ii', name: 'a distant key' });
    expect(rel(aMinor, 'E', 'major')).toEqual({ numeral: 'V', name: 'the dominant' });
    expect(rel(aMinor, 'D', 'major')).toEqual({ numeral: 'IV', name: 'the subdominant' });
  });
});

describe('pivotChords', () => {
  it('lists diatonic pivots first, pre-dominants of the new key leading (book §22.4: C to G, vi = ii)', () => {
    const pivots = pivotChords(C, G);
    expect(pivots[0]).toMatchObject({ kind: 'diatonic', from: { text: 'vi' }, to: { text: 'ii' } });
    const diatonic = pivots
      .filter((p) => p.kind === 'diatonic')
      .map((p) => `${p.from.text}=${p.to.text}`);
    expect(diatonic).toEqual(expect.arrayContaining(['vi=ii', 'I=IV', 'V=I', 'iii=vi']));
    // Kinds come in order: diatonic, then chromatic, then enharmonic.
    const order = pivots.map((p) => ['diatonic', 'chromatic', 'enharmonic'].indexOf(p.kind));
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it('finds chromatic pivots: borrowed chords, secondary dominants and the Neapolitan (§22.6)', () => {
    expect(pairs(C, key('E♭', 'major'))).toEqual(
      expect.arrayContaining(['iv=ii', '♭VI=IV', '♭III=I', 'N=♭VII']),
    );
    expect(pairs(C, key('A♭', 'major'))).toEqual(expect.arrayContaining(['N=IV', '♭VI=I']));
    expect(pivotChords(C, key('E♭', 'major')).every((p) => p.kind !== 'diatonic')).toBe(true);
    expect(pairs(C, G)).toEqual(expect.arrayContaining(['V/V=V', 'V7/V=V7']));
  });

  it('keeps secondary dominants in both keys, last of the chromatic pivots, but no secondary leading-tone chords in both (§22.6.1)', () => {
    const pivots = pivotChords(C, G);
    expect(pairs(C, G)).toContain('V7/ii=V7/V');
    const chromatic = pivots.filter((p) => p.kind === 'chromatic');
    const firstBoth = chromatic.findIndex((p) => p.from.applied && p.to.applied);
    expect(chromatic.slice(firstBoth).every((p) => p.from.applied && p.to.applied)).toBe(true);
    for (const p of pivots) {
      if (p.from.applied !== undefined && p.to.applied !== undefined)
        expect(p.to.numeral).toBe('V');
    }
  });

  it('finds V7 = Ger+6 both ways (§23.2)', () => {
    const toB = pivotChords(C, key('B', 'major')).find((p) => p.from.text === 'V7');
    expect(toB).toMatchObject({ kind: 'enharmonic', to: { text: 'Ger+6' } });
    const toDb = pivotChords(C, key('D♭', 'major')).find((p) => p.from.text === 'Ger+6');
    expect(toDb).toMatchObject({ kind: 'enharmonic', to: { text: 'V7' } });
    expect(toDb && pivotText(C, key('D♭', 'major'), toDb)).toBe(
      'Ger+6 in C major = V7 in D♭ major (A♭–C–E♭–G♭)',
    );
  });

  it('respells a diminished seventh as vii°7 of other keys (§23.3)', () => {
    // B°7 in C is G♯°7, D°7, F°7 too: vii°7 of A, E♭ and G♭, minor or major.
    const into = ['A', 'E♭', 'G♭'].map((t) =>
      pivotChords(C, key(t, 'minor')).find((p) => p.to.text === 'vii°7' && p.from.text === 'vii°7'),
    );
    expect(into.map((p) => p?.toChord.symbol)).toEqual(['G♯°7', 'D°7', 'F°7']);
    expect(into.map((p) => p?.kind)).toEqual(['enharmonic', 'enharmonic', 'enharmonic']);
  });

  it('respells the augmented triad V+ as V+ of keys a major third away', () => {
    for (const t of ['E', 'A♭']) {
      const p = pivotChords(C, key(t, 'major')).find((q) => q.to.text === 'V+');
      expect(p).toMatchObject({ kind: 'enharmonic', from: { text: 'V+' } });
    }
  });

  it('keeps to one spelling without enharmonic pivots', () => {
    const pivots = pivotChords(C, key('D♭', 'major'), { enharmonic: false });
    expect(pivots.some((p) => p.kind === 'enharmonic')).toBe(false);
    expect(pivots.length).toBeGreaterThan(0);
  });
});

describe('pivotModulation', () => {
  it('writes a short modulation in the builder syntax', () => {
    const [first] = pivotChords(C, G);
    expect(first && pivotModulation(C, G, first)).toBe('C: I G: vi=ii V7 I');
    const I = pivotChords(C, G).find((p) => p.from.text === 'I');
    // When the pivot is the old tonic, the old V comes first.
    expect(I && pivotModulation(C, G, I)).toBe('C: I V G: I=IV V7 I');
  });

  it('reads back and voices for every pivot between closely related keys and a few distant ones', () => {
    const froms = [C, aMinor, key('E♭', 'major'), key('F♯', 'minor')];
    for (const from of froms) {
      const tos = [
        ...closelyRelatedKeys(from),
        key(from.tonic.letter === 'C' ? 'D♭' : 'B', 'major'),
      ];
      for (const to of tos) {
        for (const p of pivotChords(from, to)) {
          const text = pivotModulation(from, to, p);
          const parsed = parseProgression(text, from);
          expect(parsed.ok, `${formatKey(from)} → ${formatKey(to)}: ${text}`).toBe(true);
          if (!parsed.ok) continue;
          const last = parsed.chords.at(-1);
          expect(last && sameKey(last.key, to)).toBe(true);
          expect(voiceAnalysed(parsed.chords)).toHaveLength(parsed.chords.length);
        }
      }
    }
  });
});
