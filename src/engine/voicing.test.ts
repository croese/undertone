import { allKeys, formatKey, key } from './key';
import {
  formatPitch,
  parsePitch,
  parsePitchName,
  type Pitch,
  pitchToMidi,
  samePitchName,
  staffStep,
} from './pitch';
import { type ProgressionChord, parseProgression, voiceAnalysed } from './progression';
import { diatonicChord } from './roman';
import { checkVoiceLeading, type FourVoices } from './voiceLeading';
import { augmentedSeconds, parallelPerfects, voiceProgression } from './voicing';

const names = (chords: ReturnType<typeof voiceProgression>) =>
  chords.map((c) => c.map(formatPitch).join(' '));

describe('voiceProgression', () => {
  it('voices I–IV–V–I in C with the tonic on top at the end and smooth upper voices', () => {
    const c = key('C', 'major');
    const chords = [1, 4, 5, 1].map((d) => diatonicChord(c, d));
    const voiced = voiceProgression(chords, parsePitchName('C'));
    expect(names(voiced).at(-1)).toMatch(/^C\d .* C\d$/);
    for (const chord of voiced) {
      const midis = chord.map(pitchToMidi);
      expect(midis).toEqual([...midis].sort((a, b) => a - b));
      expect(midis[0]).toBeGreaterThanOrEqual(40);
      expect(midis[3]).toBeLessThanOrEqual(79);
      // Close position: the upper three within an octave.
      expect((midis[3] as number) - (midis[1] as number)).toBeLessThan(12);
    }
    // Each upper voice moves by at most a 4th between chords.
    const midis = voiced.map((c) => c.map(pitchToMidi));
    for (let i = 1; i < midis.length; i++) {
      for (let v = 1; v < 4; v++) {
        const move = (midis[i]?.[v] ?? 0) - (midis[i - 1]?.[v] ?? 0);
        expect(Math.abs(move)).toBeLessThanOrEqual(5);
      }
    }
  });

  it('smoothBass: no 7th in the bass where a step will do, and off by default (M10)', () => {
    const parsed = parseProgression('I IV6 V I', key('C', 'major'));
    if (!parsed.ok) throw new Error(parsed.error);
    const leaps = (smoothBass: boolean) =>
      ['C', 'E', 'G'].map((top) => {
        const v = voiceAnalysed(parsed.chords, parsePitchName(top), { smoothBass });
        return v.slice(1).map((c, i) => staffStep(c[0] as Pitch) - staffStep(v[i]?.[0] as Pitch));
      });
    for (const moves of leaps(true)) expect(moves[1]).toBe(-1);
    for (const top of ['C', 'E', 'G'].map(parsePitchName))
      expect(voiceAnalysed(parsed.chords, top, { smoothBass: false })).toEqual(
        voiceAnalysed(parsed.chords, top),
      );
  });

  it("puts the chord's bass note in the bass, and leaves it out of the upper voices for sevenths", () => {
    const g = key('G', 'major');
    const [v65] = voiceProgression([diatonicChord(g, 5, true, 1)]);
    expect(v65?.[0]?.letter).toBe('F');
    expect(v65?.[0]?.accidental).toBe(1);
    expect(
      v65
        ?.slice(1)
        .map((p) => p.letter)
        .sort(),
    ).toEqual(['A', 'C', 'D']);
    expect(voiceProgression([])).toEqual([]);
  });

  it('ignores a requested top note that is not in the chord', () => {
    const [chord] = voiceProgression([diatonicChord(key('C', 'major'), 1)], parsePitchName('D'));
    expect(chord).toHaveLength(4);
  });

  it('avoids parallels and augmented 2nds in I–IV–V–I and the cadence patterns, in every key', () => {
    const patterns: [number, number][][] = [
      [
        [1, 0],
        [4, 0],
        [5, 0],
        [1, 0],
      ],
      [
        [1, 0],
        [2, 1],
        [5, 0],
        [1, 0],
      ],
      [
        [1, 0],
        [4, 0],
        [5, 1],
        [1, 0],
      ],
      [
        [1, 0],
        [6, 0],
        [5, 0],
      ],
      [
        [1, 0],
        [4, 0],
        [5, 0],
        [6, 0],
      ],
      [
        [1, 0],
        [2, 1],
        [5, 0],
        [6, 0],
      ],
      [
        [1, 0],
        [6, 0],
        [4, 0],
        [1, 0],
      ],
    ];
    for (const k of [...allKeys('major'), ...allKeys('minor')]) {
      for (const pattern of patterns) {
        const chords = pattern.map(([d, inv]) => diatonicChord(k, d, false, inv));
        for (const top of [undefined, ...(chords.at(-1)?.tones ?? [])]) {
          // V–VI in minor with ♭6̂ on top can't be written cleanly: from 5̂ it makes octaves with the bass,
          // from the leading tone an augmented 2nd, from 2̂ an augmented 4th. No caller asks for it.
          const deceptiveMinor =
            k.mode === 'minor' && pattern.at(-1)?.[0] === 6 && pattern.at(-2)?.[0] === 5;
          if (deceptiveMinor && top && samePitchName(top, chords.at(-1)?.root ?? top)) continue;
          const spelled = voiceProgression(chords, top);
          const voiced = spelled.map((c) => c.map(pitchToMidi));
          for (let i = 1; i < voiced.length; i++) {
            expect(parallelPerfects(voiced[i - 1] ?? [], voiced[i] ?? [])).toBe(0);
            expect(augmentedSeconds(spelled[i - 1] ?? [], spelled[i] ?? [])).toBe(0);
          }
        }
      }
    }
  });
});

describe('augmentedSeconds', () => {
  const ps = (text: string) => text.split(' ').map(parsePitch);
  it('counts voices moving one letter by three half steps', () => {
    // A minor VI→V the bad way: F→G♯ in the tenor.
    expect(augmentedSeconds(ps('F2 F3 A3 C4'), ps('E2 G#3 B3 E4'))).toBe(1);
    expect(augmentedSeconds(ps('Bb3'), ps('C#4'))).toBe(1);
    // F→A♭ is a minor 3rd, F→G a major 2nd, F→E a minor 2nd: fine.
    expect(augmentedSeconds(ps('F4 F4 F4'), ps('Ab4 G4 E4'))).toBe(0);
  });
});

describe('parallelPerfects', () => {
  it('counts consecutive perfect 5ths and octaves between any two voices', () => {
    // C–G–C–E → D–A–D–F♯: bass/tenor 5ths and bass/alto octaves move in parallel.
    expect(parallelPerfects([48, 55, 60, 64], [50, 57, 62, 66])).toBe(2);
    // Contrary 5ths (C–G up to D–A an octave lower) still count.
    expect(parallelPerfects([48, 67], [50, 57])).toBe(1);
    // Held notes, a 5th to a 6th, and a 5th to an octave don't.
    expect(parallelPerfects([48, 55], [48, 55])).toBe(0);
    expect(parallelPerfects([48, 55], [50, 59])).toBe(0);
    expect(parallelPerfects([48, 55], [50, 62])).toBe(0);
  });
});

describe('doubling and 7ths without tendencies (PLAN M7, reviews of M6a–M6c)', () => {
  const leadingToneCount = (
    voices: readonly { letter: string; accidental: number }[],
    lt: string,
  ) => voices.filter((p) => p.letter === lt && p.accidental === 0).length;

  it('never doubles the leading tone in V⁶ (V – V⁶ – V⁶₄) or root-position vii°', () => {
    const C = key('C', 'major');
    for (const chords of [
      [diatonicChord(C, 5), diatonicChord(C, 5, false, 1), diatonicChord(C, 5, false, 2)],
      [diatonicChord(C, 1), diatonicChord(C, 7), diatonicChord(C, 1)],
      [diatonicChord(C, 1), diatonicChord(C, 5, false, 1), diatonicChord(C, 1)],
    ]) {
      for (const [i, voices] of voiceProgression(chords).entries()) {
        if (chords[i]?.tones.some((t) => t.letter === 'B'))
          expect(leadingToneCount(voices, 'B')).toBe(1);
      }
    }
  });

  it('lets the 7th of a diatonic V7 and vii°7 fall by step', () => {
    const C = key('C', 'major');
    const a = key('A', 'minor');
    for (const [k, chords] of [
      [C, [diatonicChord(C, 5, true), diatonicChord(C, 1)]],
      [a, [diatonicChord(a, 7, true), diatonicChord(a, 1)]],
    ] as const) {
      const seventh = chords[0].tones[3];
      const [from, to] = voiceProgression(chords);
      const v = from?.findIndex((p) => seventh && samePitchName(p, seventh)) ?? -1;
      expect(v, formatKey(k)).toBeGreaterThanOrEqual(0);
      const move =
        pitchToMidi(to?.[v] ?? parsePitch('C4')) - pitchToMidi(from?.[v] ?? parsePitch('C4'));
      expect([-1, -2]).toContain(move);
    }
  });
});

describe('review follow-ups (M7c)', () => {
  const voiced = (text: string, k: ReturnType<typeof key>) => {
    const parsed = parseProgression(text, k);
    if (!parsed.ok) throw new Error(parsed.error);
    const voicing = voiceAnalysed(parsed.chords);
    const found = checkVoiceLeading(
      voicing.map((v, i) => ({
        voices: v as unknown as FourVoices,
        chord: (parsed.chords[i] as ProgressionChord).chord,
        analysis: (parsed.chords[i] as ProgressionChord).analysis,
      })),
      k,
    );
    return { names: names(voicing), found: found.map((f) => `${f.severity} ${f.rule} ${f.chord}`) };
  };

  it('voices i – V/III – V⁶₅ – i⁶ in E minor as it did in 0.7.0', () => {
    // Unchanged since 0.7.0 (DECISIONS "M7c decisions"). Its one error belongs to the progression: V⁶₅ puts the
    // leading tone in the bass, and i⁶ wants G there, so D♯ can't rise in any voicing.
    const { names: v, found } = voiced('i V/III V65 i6', key('E', 'minor'));
    expect(v).toEqual(['E3 E4 G4 B4', 'D3 F♯4 A4 D5', 'D♯3 F♯4 A4 B4', 'G3 E4 G4 B4']);
    expect(found).toEqual(['error leadingTone 3']);
  });

  it('doubles the root of i before N⁶ in F minor', () => {
    const { names: v, found } = voiced('i N6 V i', key('F', 'minor'));
    expect(v[0]).toMatch(/^F\d .*F\d/);
    expect(found).toEqual([]);
  });
});
