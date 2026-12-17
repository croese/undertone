import { classifyNct, type Embellishment, nctOptions } from './embellishment';
import { key } from './key';
import { formatPitch, parsePitch, type PitchName } from './pitch';
import { parseRoman } from './roman';
import {
  checkVoiceLeading,
  type FourVoices,
  nctKinds,
  type VoicedChord,
  voiceLeadingErrors,
} from './voiceLeading';

const C = key('C', 'major');
const a = key('A', 'minor');
const P = parsePitch;
const off = (n: string): Embellishment => ({ pitch: P(n), onBeat: false });
const on = (n: string): Embellishment => ({ pitch: P(n), onBeat: true });

describe('classifyNct (book §28.3)', () => {
  it('names the NCTs after the beat', () => {
    expect(classifyNct(off('D4'), P('C4'), undefined, P('E4'))).toBe('passing');
    expect(classifyNct(off('C♯4'), P('C4'), undefined, P('D4'))).toBe('chromaticPassing');
    expect(classifyNct(off('D♭4'), P('D4'), undefined, P('C4'))).toBe('chromaticPassing');
    expect(classifyNct(off('D4'), P('C4'), undefined, P('C4'))).toBe('neighbor');
    expect(classifyNct(off('B3'), P('C4'), undefined, P('C4'))).toBe('neighbor');
    expect(classifyNct(off('C4'), P('D4'), undefined, P('C4'))).toBe('anticipation');
    expect(classifyNct(off('E4'), P('D4'), undefined, P('C4'))).toBe('escape');
  });

  it('names the NCTs on the beat', () => {
    expect(classifyNct(on('F4'), P('E4'), P('F4'), undefined)).toBe('suspension');
    expect(classifyNct(on('B3'), P('C4'), P('B3'), undefined)).toBe('retardation');
    expect(classifyNct(on('E4'), P('D4'), P('C4'), undefined)).toBe('appoggiatura');
    expect(classifyNct(on('D4'), P('E4'), P('C4'), undefined)).toBe('passing');
  });

  it("finds nothing for a note that isn't one", () => {
    // A leap in and a leap out, a step and a leap the same way, no note to go to.
    expect(classifyNct(off('F4'), P('C4'), undefined, P('A4'))).toBeNull();
    expect(classifyNct(off('D4'), P('C4'), undefined, P('G4'))).toBeNull();
    expect(classifyNct(off('D4'), P('C4'), undefined, undefined)).toBeNull();
    // An unprepared "suspension": a leap in, then a step on the same way.
    expect(classifyNct(on('F4'), P('E4'), P('A4'), undefined)).toBeNull();
  });
});

describe('nctOptions (the pick-and-place menu)', () => {
  const tones = (...ns: string[]): PitchName[] => ns.map((n) => P(`${n}4`));
  const ids = (o: ReturnType<typeof nctOptions>) =>
    o.map(
      (x) => `${x.id} ${formatPitch(x.embellishment.pitch)}${x.embellishment.onBeat ? ' on' : ''}`,
    );

  it('offers a passing tone across a 3rd, spelled in the key', () => {
    const o = nctOptions({ here: P('E4'), chordTones: tones('C', 'E', 'G'), after: P('C4') }, C);
    expect(ids(o)).toEqual(['passing D4']);
  });

  it('spells passing tones in minor as the line goes (raised 6̂ and 7̂ going up)', () => {
    const up = nctOptions({ here: P('E4'), chordTones: tones('E', 'G♯', 'B'), after: P('G♯4') }, a);
    expect(ids(up)).toEqual(['passing F♯4']);
    const down = nctOptions({ here: P('A4'), chordTones: tones('A', 'C', 'E'), after: P('F4') }, a);
    expect(ids(down)).toEqual(['passing G4']);
  });

  it('offers neighbours on a repeated note, the lower one in minor as the leading tone', () => {
    const o = nctOptions({ here: P('A4'), chordTones: tones('A', 'C', 'E'), after: P('A4') }, a);
    expect(ids(o)).toEqual(['upperNeighbor B4', 'lowerNeighbor G♯4']);
  });

  it('offers a chromatic passing tone, an anticipation and an escape tone across a step', () => {
    const up = nctOptions({ here: P('C4'), chordTones: tones('C', 'E', 'G'), after: P('D4') }, C);
    expect(ids(up)).toEqual(['chromaticPassing C♯4', 'anticipation D4', 'escape B3']);
    const down = nctOptions({ here: P('D5'), chordTones: tones('G', 'B', 'D'), after: P('C5') }, C);
    expect(ids(down)).toEqual(['chromaticPassing D♭5', 'anticipation C5', 'escape E5']);
  });

  it('offers a suspension, a retardation and an appoggiatura from the chord before', () => {
    const sus = nctOptions({ here: P('E4'), chordTones: tones('C', 'E', 'G'), before: P('F4') }, C);
    expect(ids(sus)).toEqual(['suspension F4 on']);
    const ret = nctOptions({ here: P('C5'), chordTones: tones('C', 'E', 'G'), before: P('B4') }, C);
    expect(ids(ret)).toEqual(['retardation B4 on', 'appoggiatura D5 on']);
  });

  it("doesn't offer a note of the chord itself", () => {
    // C4 to E4 over a C–E–G–D chord (add9 here for the test): D is a chord tone, so no passing tone.
    const o = nctOptions(
      { here: P('C4'), chordTones: tones('C', 'E', 'G', 'D'), after: P('E4') },
      C,
    );
    expect(o).toEqual([]);
  });
});

/** "C3 G3 E4 C5" bass first, with the numeral; `ncts` as "A:off:D5" (voice letter, beat, pitch). */
function ch(notes: string, numeral: string, ncts = '', k = C): VoicedChord {
  const voices = notes.split(' ').map(P) as unknown as FourVoices;
  const chord = parseRoman(numeral, k);
  if (!chord) throw new Error(numeral);
  const e: (Embellishment | null)[] = [null, null, null, null];
  for (const t of ncts.split(' ').filter(Boolean)) {
    const [v, beat, p] = t.split(':') as [string, string, string];
    e['BTAS'.indexOf(v)] = { pitch: P(p), onBeat: beat === 'on' };
  }
  return { voices, chord, ncts: e };
}

const rulesOf = (chords: VoicedChord[], k = C) => checkVoiceLeading(chords, k).map((v) => v.rule);

describe('the checker with non-chord tones (book §28.2–28.3)', () => {
  it('passes good NCTs: a passing tone, a 4–3 suspension and a neighbour', () => {
    const prog = [
      ch('C3 G3 E4 C5', 'I', 'S:off:D5'),
      ch('F2 A3 F4 C5', 'IV'),
      ch('G2 G3 D4 B4', 'V', 'T:off:A3'),
      ch('C3 G3 E4 C5', 'I'),
    ];
    // The soprano's D5 runs C5–D5–C5: a neighbour; the tenor's A3 G3–A3–G3 too.
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
    expect(nctKinds(prog)[0]?.[3]).toBe('neighbour tone');
  });

  it('accepts a suspension prepared in the chord before', () => {
    const prog = [ch('F2 A3 F4 C5', 'IV'), ch('C3 G3 E4 C5', 'I', 'A:on:F4')];
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
    expect(nctKinds(prog)[1]?.[2]).toBe('suspension');
  });

  it("flags a non-chord tone that isn't one", () => {
    // The alto leaps to F4 and leaps on to C4: neither a step in nor a step out.
    const prog = [ch('C3 G3 C4 E5', 'I', 'A:off:F4'), ch('F2 A3 C4 F5', 'IV')];
    const v = checkVoiceLeading(prog, C).find((x) => x.rule === 'nonChordTone');
    expect(v).toMatchObject({ chord: 0, voices: ['alto'] });
  });

  it('flags parallels an NCT makes (§28.2)', () => {
    // The soprano's passing tone D5 is a 5th over the bass's G2; both move up a step, to E5 over A2.
    const prog = [ch('G2 B3 G4 C5', 'I6/4', 'S:off:D5'), ch('A2 C4 A4 E5', 'vi')];
    expect(rulesOf(prog)).toContain('parallelFifths');
  });

  it('flags two NCTs at once that clash, but not two in 3rds (§28.3)', () => {
    // F4 and D5, a 6th apart: consonant.
    const sixth = [ch('C3 G3 E4 C5', 'I', 'A:off:F4 S:off:D5'), ch('G2 G3 G4 B4', 'V')];
    expect(rulesOf(sixth)).not.toContain('nctClash');
    // F4 and B4, a tritone.
    const tritone = [ch('C3 G3 E4 C5', 'I', 'A:off:F4 S:off:B4'), ch('F2 A3 G4 A4', 'IV')];
    expect(rulesOf(tritone)).toContain('nctClash');
  });

  it('flags an augmented 2nd into a passing tone in minor', () => {
    // A minor: F4–G♯4 is an augmented 2nd; the passing tone between E and G♯ must be F♯.
    const prog = [ch('A2 E3 C4 E4', 'i', 'S:off:F4', a), ch('E2 E3 B3 G♯4', 'V', '', a)];
    expect(rulesOf(prog, a)).toContain('augmentedMelodic');
  });
});
