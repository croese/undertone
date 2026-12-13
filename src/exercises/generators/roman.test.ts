import { formatKey, key, signatureCount } from '../../engine/key';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../engine/roman';
import { createRng } from '../framework/rng';
import type { Answer, Mode, Question } from '../framework/types';
import { placeChord, romanLabel } from './harmony';
import { type RomanData, romanGenerator as gen, type RomanParams } from './roman';

const params = (raw: Record<string, unknown> = {}): RomanParams => gen.parse(raw);

function q(
  mode: Mode,
  tonic: string,
  keyMode: 'major' | 'minor',
  degree: number,
  seventh = false,
  inversion = 0,
): Question<RomanData> {
  const k = key(tonic, keyMode);
  const chord = diatonicChord(k, degree, seventh, inversion);
  const analysis = romanNumeral(chord, k);
  if (!analysis) throw new Error('not diatonic');
  return {
    id: 'x',
    generator: 'roman',
    mode,
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data: {
      key: k,
      degree,
      seventh,
      chord,
      analysis,
      clef: 'treble',
      voicing: placeChord(chord, 'treble'),
      choices: [],
    },
  };
}
const check = (question: Question<RomanData>, answer: Answer) => gen.check(question, answer);
const id = (degree: number, seventh: boolean, inversion: number) =>
  `${String(degree)}/${seventh ? '7' : '3'}/${String(inversion)}`;

describe('roman params', () => {
  it('fills defaults and rejects bad values', () => {
    expect(params()).toEqual({
      keyModes: ['major'],
      maxKeyAccidentals: 4,
      degrees: [1, 2, 3, 4, 5, 6, 7],
      sevenths: 'none',
      maxInversion: 0,
      clefs: ['treble'],
    });
    expect(() => params({ degrees: [8, 1] })).toThrow();
    expect(() => params({ degrees: [1] })).toThrow();
  });
});

describe('roman questions', () => {
  it('uses the keys, degrees, sevenths and inversions asked for', () => {
    const rng = createRng(1);
    const p = params({
      keyModes: ['minor'],
      maxKeyAccidentals: 2,
      degrees: [2, 5],
      sevenths: 'only',
      maxInversion: 3,
    });
    for (let i = 0; i < 100; i++) {
      const { data } = gen.generate(rng, p, 'read');
      expect(data.key.mode).toBe('minor');
      expect(Math.abs(signatureCount(data.key))).toBeLessThanOrEqual(2);
      expect([2, 5]).toContain(data.degree);
      expect(data.chord.tones).toHaveLength(4);
    }
  });

  it('read: offers six numerals including the answer, in order', () => {
    const rng = createRng(2);
    for (let i = 0; i < 40; i++) {
      const question = gen.generate(rng, params({ maxInversion: 2 }), 'read');
      expect(question.prompt.staff?.keySignature).toEqual(question.data.key);
      const options = question.input.kind === 'choice' ? question.input.options : [];
      expect(options).toHaveLength(6);
      expect(options.map((o) => o.id)).toContain(
        id(question.data.degree, false, question.data.chord.inversion),
      );
      expect(options.some((o) => o.label === romanLabel(question.data.analysis))).toBe(true);
    }
  });

  it('hear: plays a cadence first, root position, and offers the degrees as numerals', () => {
    const question = gen.generate(
      createRng(3),
      params({ degrees: [1, 4, 5], keyModes: ['minor'], maxInversion: 2 }),
      'hear',
    );
    expect(question.prompt.context).toHaveLength(4);
    expect(question.prompt.audio).toEqual([question.data.voicing.map(pitchToMidi)]);
    expect(question.data.chord.inversion).toBe(0);
    expect(question.input.kind === 'choice' && question.input.options.map((o) => o.label)).toEqual([
      'i',
      'iv',
      'V',
    ]);
  });

  it('write and play: name the key and the numeral', () => {
    const rng = createRng(4);
    const write = gen.generate(rng, params(), 'write');
    expect(write.prompt.text).toBe(
      `In ${formatKey(write.data.key)}, write ${romanLabel(write.data.analysis)} (treble clef).`,
    );
    expect(write.input).toMatchObject({
      kind: 'staff',
      keySignature: write.data.key,
      maxColumns: 1,
    });
    expect(gen.generate(rng, params(), 'play').input).toEqual({ kind: 'notes', count: 3 });
  });

  it('solves every mode', () => {
    const rng = createRng(5);
    for (const mode of gen.modes) {
      for (let i = 0; i < 25; i++) {
        const question = gen.generate(
          rng,
          params({
            keyModes: ['major', 'minor'],
            sevenths: 'mixed',
            maxInversion: 3,
            maxKeyAccidentals: 7,
          }),
          mode,
        );
        expect(check(question, gen.solve(question)).correct).toBe(true);
      }
    }
  });
});

describe('checking Roman numerals', () => {
  it('read: right inversion, wrong inversion, wrong chord', () => {
    const question = q('read', 'D', 'major', 5, true, 1);
    expect(check(question, { kind: 'choice', id: id(5, true, 1) }).feedback.message).toBe(
      'Yes: V⁶₅. V⁶₅ in D major is the chord on the 5th note, A: A C♯ E G. The figures put C♯ in the bass.',
    );
    expect(check(question, { kind: 'choice', id: id(5, true, 0) }).feedback.message).toMatch(
      /^It's V⁶₅, not V⁷\. Right chord, wrong inversion: C♯ is in the bass\./,
    );
    const wrong = check(question, { kind: 'choice', id: id(7, true, 0) });
    expect(wrong.feedback.message).toMatch(
      /Stack the notes in thirds to find the root: A, the 5th note of D major\./,
    );
    expect(wrong.confusion).toEqual({ topic: 'roman:major', expected: 'V⁶₅', given: 'viiø⁷' });
  });

  it('read: explains the raised leading tone in minor', () => {
    const question = q('read', 'C', 'minor', 7);
    expect(check(question, { kind: 'choice', id: id(7, false, 0) }).feedback.message).toBe(
      'Yes: vii°. vii° in c minor is the chord on the 7th note, B: B D F. In minor, chords on 5 and 7 use the raised leading tone (harmonic minor).',
    );
  });

  it('hear: names the function of both chords', () => {
    const question = q('hear', 'G', 'major', 6);
    expect(check(question, { kind: 'choice', id: '6' }).feedback.context).toHaveLength(4);
    const wrong = check(question, { kind: 'choice', id: '4' });
    expect(wrong.feedback.message).toBe(
      'It was vi, not IV. The submediant chord shares two notes with the tonic chord but has the other colour (major vs. minor). The subdominant chord moves away from home, softly.',
    );
    expect(wrong.confusion).toEqual({ topic: 'roman:major', expected: 'vi', given: 'IV' });
  });

  it('write and play: check the chord with the key signature', () => {
    const question = q('write', 'Bb', 'major', 2, false, 1);
    expect(
      check(question, { kind: 'staff', columns: [['Eb4', 'G4', 'C5'].map(parsePitch)] }).correct,
    ).toBe(true);
    const r = check(question, { kind: 'staff', columns: [['E4', 'G4', 'C5'].map(parsePitch)] });
    expect(r.feedback.message).toMatch(/^E4 isn't part of ii⁶ in B♭ major; it needs E♭\./);
    expect(r.feedback.answer.keySignature).toEqual(key('Bb', 'major'));
    expect(
      check(q('play', 'Bb', 'major', 2, false, 1), { kind: 'notes', midis: [63, 67, 72] }).correct,
    ).toBe(true);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => check(q('read', 'C', 'major', 1), { kind: 'steps', steps: [] })).toThrow();
  });
});
