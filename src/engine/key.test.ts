import {
  allKeys,
  conventionalTonic,
  degreeNameOf,
  degreeNote,
  diatonicNotes,
  estimateKey,
  formatKey,
  isInKey,
  key,
  keyCollection,
  keyFromDegree,
  keyFromSignature,
  keyId,
  keySignature,
  type KeyContext,
  parallelKey,
  parseKeyId,
  relativeKey,
  sameKey,
  signatureAccidental,
  signatureCount,
} from './key';
import { formatPitchName, parsePitchName } from './pitch';

const sig = (tonic: string, mode: 'major' | 'minor') =>
  keySignature(key(tonic, mode)).accidentals.map(formatPitchName).join(' ');

describe('key signatures (ch. 2.3, 3.3)', () => {
  it('lists sharps and flats in order', () => {
    expect(sig('C', 'major')).toBe('');
    expect(sig('E', 'major')).toBe('F♯ C♯ G♯ D♯');
    expect(sig('A♭', 'major')).toBe('B♭ E♭ A♭ D♭');
    expect(sig('C♯', 'major')).toBe('F♯ C♯ G♯ D♯ A♯ E♯ B♯');
    expect(sig('g♯', 'minor')).toBe('F♯ C♯ G♯ D♯ A♯');
    expect(sig('f', 'minor')).toBe('B♭ E♭ A♭ D♭');
  });

  it('handles theoretical keys with double accidentals', () => {
    expect(signatureCount(key('G♯', 'major'))).toBe(8);
    expect(sig('G♯', 'major').split(' ')[0]).toBe('F𝄪');
    expect(sig('F♭', 'major').split(' ').at(-1)).toBe('B𝄫');
  });

  it('works back from a signature', () => {
    expect(formatKey(keyFromSignature(-3, 'major'))).toBe('E♭ major');
    expect(formatKey(keyFromSignature(-3, 'minor'))).toBe('c minor');
    expect(formatKey(keyFromSignature(7, 'major'))).toBe('C♯ major');
    expect(signatureAccidental(2, 'C')).toBe(1);
    expect(signatureAccidental(2, 'G')).toBe(0);
    expect(signatureAccidental(-1, 'B')).toBe(-1);
  });

  it('relates keys', () => {
    expect(formatKey(relativeKey(key('E♭', 'major')))).toBe('c minor');
    expect(formatKey(relativeKey(key('f♯', 'minor')))).toBe('A major');
    expect(formatKey(parallelKey(key('D', 'major')))).toBe('d minor');
    expect(sameKey(key('d', 'minor'), parallelKey(key('D', 'major')))).toBe(true);
    expect(sameKey(key('D', 'minor'), key('D', 'major'))).toBe(false);
  });
});

describe('notes in a key', () => {
  it('lists diatonic notes and the minor collection with raised 6̂ and 7̂', () => {
    expect(diatonicNotes(key('B♭', 'major')).map(formatPitchName).join(' ')).toBe(
      'B♭ C D E♭ F G A',
    );
    expect(keyCollection(key('a', 'minor')).map(formatPitchName).join(' ')).toBe(
      'A B C D E F G F♯ G♯',
    );
    expect(formatPitchName(degreeNote(key('c', 'minor'), 7, true))).toBe('B');
    expect(isInKey(parsePitchName('G♯'), key('a', 'minor'))).toBe(true);
    expect(isInKey(parsePitchName('G♯'), key('C', 'major'))).toBe(false);
  });

  it('names scale degrees of notes', () => {
    expect(degreeNameOf(key('E♭', 'minor'), parsePitchName('D♭'))).toBe('subtonic');
    expect(degreeNameOf(key('E♭', 'minor'), parsePitchName('D'))).toBe('leading tone');
    expect(degreeNameOf(key('G', 'major'), parsePitchName('F♯'))).toBe('leading tone');
    expect(degreeNameOf(key('G', 'major'), parsePitchName('C'))).toBe('subdominant');
    expect(degreeNameOf(key('G', 'major'), parsePitchName('F'))).toBeNull();
  });

  it('finds a key from a degree name', () => {
    expect(formatKey(keyFromDegree(parsePitchName('F'), 'subtonic', 'major'))).toBe('G major');
    expect(formatKey(keyFromDegree(parsePitchName('G♯'), 'leading tone', 'minor'))).toBe('a minor');
  });
});

describe('key finding', () => {
  const weights = (names: string[]) => {
    const w = new Array<number>(12).fill(0);
    for (const n of names) {
      const p = parsePitchName(n);
      const pc = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[p.letter] + p.accidental + 12) % 12;
      w[pc] = (w[pc] ?? 0) + 1;
    }
    return w;
  };

  it('finds the key of a scale or a cadence', () => {
    const top = (names: string[]) => {
      const [first] = estimateKey(weights(names));
      return first ? formatKey(first.key) : null;
    };
    expect(top(['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'G', 'E'])).toBe('C major');
    // i–iv–V–i in g♯ minor.
    const notes = ['G♯', 'B', 'D♯', 'C♯', 'E', 'G♯', 'D♯', 'F𝄪', 'A♯', 'G♯', 'B', 'D♯', 'G♯'];
    expect(top(notes)).toBe('g♯ minor');
  });

  it('returns nothing for no information', () => {
    expect(estimateKey(new Array<number>(12).fill(0))).toEqual([]);
    expect(() => estimateKey([1, 2])).toThrow();
  });

  it('uses the conventional tonic spelling', () => {
    expect(formatPitchName(conventionalTonic(1, 'major'))).toBe('D♭');
    expect(formatPitchName(conventionalTonic(8, 'minor'))).toBe('G♯');
    expect(formatPitchName(conventionalTonic(6, 'major'))).toBe('F♯');
    expect(formatPitchName(conventionalTonic(10, 'minor'))).toBe('B♭');
  });
});

describe('key lists and ids', () => {
  it('lists the 15 keys per mode and round-trips ids', () => {
    expect(allKeys('major')).toHaveLength(15);
    expect(formatKey(allKeys('minor')[0] as KeyContext)).toBe('a♭ minor');
    for (const k of [...allKeys('major'), ...allKeys('minor')])
      expect(sameKey(parseKeyId(keyId(k)), k)).toBe(true);
    expect(keyId(key('B♭', 'major'))).toBe('B♭-major');
    expect(() => parseKeyId('H-major')).toThrow();
    expect(() => parseKeyId('C-lydian')).toThrow();
  });
});
