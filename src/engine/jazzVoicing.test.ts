import { describe, expect, it } from 'vitest';
import { JAZZ_FAMILIES, makeJazzChord, parseJazzSymbol } from './jazz';
import { guideTones, jazzVoicings, voiceJazz } from './jazzVoicing';
import { formatPitch, midiToPitchCandidates, pitchToMidi } from './pitch';

const texts = (symbol: string, style: 'guide' | 'spread' | 'close') =>
  jazzVoicings(parseJazzSymbol(symbol), style).map((v) => v.notes.map(formatPitch).join(' '));
const voice = (symbols: string, style: 'guide' | 'spread' | 'close', start?: '3rd' | '7th') =>
  voiceJazz(symbols.split(' ').map(parseJazzSymbol), style, start);

describe("the book's voicings (§31.7, read from its figures)", () => {
  it('spreads C9(13) both ways', () => {
    expect(texts('C9(13)', 'spread')).toContain('C3 E3 B♭3 D4 A4');
    expect(texts('C9(13)', 'spread')).toContain('C3 B♭3 E4 A4 D5');
  });

  it('closes C9(13) both ways', () => {
    expect(texts('C9(13)', 'close')).toContain('C3 B♭3 D4 E4 A4');
    expect(texts('C9(13)', 'close')).toContain('C3 E4 A4 B♭4 D5');
  });

  it('puts the 4th of a sus chord where the 3rd goes, and the 6th where the 7th goes', () => {
    expect(texts('C13sus', 'spread')).toEqual(
      expect.arrayContaining(['C3 F3 B♭3 D4 A4', 'C3 B♭3 F4 A4 D5']),
    );
    expect(texts('C13sus', 'close')).toEqual(
      expect.arrayContaining(['C3 B♭3 D4 F4 A4', 'C3 F4 A4 B♭4 D5']),
    );
    expect(texts('C6/9', 'spread')).toEqual(
      expect.arrayContaining(['C3 E3 A3 D4 G4', 'C3 A3 E4 G4 D5']),
    );
    expect(texts('C6/9', 'close')).toEqual(
      expect.arrayContaining(['C3 A3 D4 E4 G4', 'C3 E4 G4 A4 D5']),
    );
  });

  it('moves guide tones by step or keeps them through ii–V–I and iii–vi–ii–V–I', () => {
    const upper = (symbols: string, start: '3rd' | '7th') =>
      voice(symbols, 'guide', start)?.map((v) => v.notes.slice(1).map(formatPitch).join(' '));
    expect(upper('Gm7 C7 FΔ7', '7th')).toEqual(['F4 B♭4', 'E4 B♭4', 'E4 A4']);
    expect(upper('Am7 Dm7 Gm7 C7 FΔ7', '7th')).toEqual([
      'G4 C5',
      'F4 C5',
      'F4 B♭4',
      'E4 B♭4',
      'E4 A4',
    ]);
  });
});

describe('voicings', () => {
  it('knows the guide tones, and which chords have none', () => {
    const pair = (s: string) => {
      const c = parseJazzSymbol(s);
      const g = guideTones(c);
      return g && [c.members[g.third]?.number, c.members[g.seventh]?.number];
    };
    expect(pair('Cm9')).toEqual([3, 7]);
    expect(pair('C7sus')).toEqual([4, 7]);
    expect(pair('C6/9')).toEqual([3, 6]);
    expect(pair('C(add9)')).toBeNull();
    expect(voice('C(add9)', 'close')).toBeNull();
  });

  it('keeps five notes, saying what is left out', () => {
    const v = voice('C13(♯11)', 'close')?.[0];
    expect(v?.notes).toHaveLength(5);
    expect(v?.members).toContain('♯11');
    expect(v?.omitted).toEqual(['5', '9']);
    // Nothing to add beyond the 5th in a plain seventh chord: four notes.
    expect(voice('C7', 'spread')?.[0]?.notes).toHaveLength(4);
  });

  it('voices every chord with guide tones on every root: root lowest, within reach, nothing doubled', () => {
    const suffixes = JAZZ_FAMILIES.flatMap((f) => [...f.suffixes]);
    for (let pc = 0; pc < 12; pc++) {
      const root = midiToPitchCandidates(60 + pc).find((p) => Math.abs(p.accidental) <= 1);
      if (!root) throw new Error('no root');
      for (const s of suffixes) {
        const chord = makeJazzChord(root, s);
        if (!guideTones(chord)) continue;
        for (const style of ['guide', 'spread', 'close'] as const) {
          const all = jazzVoicings(chord, style);
          expect(new Set(all.map((v) => v.low)), `${chord.symbol} ${style}`).toEqual(
            new Set(['3rd', '7th']),
          );
          for (const v of all) {
            const midis = v.notes.map(pitchToMidi);
            expect([...midis].sort((a, b) => a - b)).toEqual(midis);
            expect(new Set(midis.map((m) => m % 12)).size).toBe(midis.length);
            // E6: a spread m7(11) on B3, which sits an octave up to keep its 3rd out of the mud.
            expect(Math.max(...midis)).toBeLessThanOrEqual(88);
            if (style === 'close') expect((midis.at(-1) ?? 0) - (midis[1] ?? 0)).toBeLessThan(12);
          }
        }
      }
    }
  });

  it('never puts a 3rd straight above a low root in a spread voicing', () => {
    for (const s of JAZZ_FAMILIES.flatMap((f) => [...f.suffixes]))
      for (let pc = 0; pc < 12; pc++) {
        const root = midiToPitchCandidates(60 + pc).find((p) => Math.abs(p.accidental) <= 1);
        if (!root) throw new Error('no root');
        for (const v of jazzVoicings(makeJazzChord(root, s), 'spread')) {
          const [a = 0, b = 0] = v.notes.map(pitchToMidi);
          expect(b - a <= 4 && a < 48, v.notes.map(formatPitch).join(' ')).toBe(false);
        }
      }
    // G with its 3rd lower goes up an octave; with the 7th lower it may stay low.
    expect(texts('G9(13)', 'spread')).not.toContain('G2 B2 F3 A3 E4');
    expect(voice('G9(13)', 'spread', '3rd')?.[0]?.notes.slice(0, 3).map(formatPitch)).toEqual([
      'G3',
      'B3',
      'F4',
    ]);
    expect(voice('G9(13)', 'spread', '7th')?.[0]?.notes.slice(0, 3).map(formatPitch)).toEqual([
      'G2',
      'F3',
      'B3',
    ]);
  });

  it('never moves a guide tone by more than a step around the circle of fifths, in any key', () => {
    for (let pc = 0; pc < 12; pc++) {
      const name = (n: number) => {
        const p = midiToPitchCandidates(60 + ((pc + n) % 12)).find(
          (x) => Math.abs(x.accidental) <= 1,
        );
        if (!p) throw new Error('no root');
        return p;
      };
      const chords = [
        makeJazzChord(name(4), 'm7'),
        makeJazzChord(name(9), 'm7'),
        makeJazzChord(name(2), 'm7'),
        makeJazzChord(name(7), '7'),
        makeJazzChord(name(0), 'Δ7'),
      ];
      for (const start of ['3rd', '7th'] as const) {
        const voiced = voiceJazz(chords, 'guide', start) ?? [];
        expect(voiced).toHaveLength(5);
        for (let i = 1; i < voiced.length; i++)
          for (const v of [1, 2]) {
            const at = (k: number) => {
              const p = voiced[k]?.notes[v];
              return p ? pitchToMidi(p) : 0;
            };
            expect(Math.abs(at(i) - at(i - 1))).toBeLessThanOrEqual(2);
          }
      }
    }
  });
});
