import { key } from '../../engine/key';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer, Mode, Question } from '../framework/types';
import {
  type ScaleDegreeData,
  scaleDegreeGenerator as gen,
  type ScaleDegreeParams,
} from './scaleDegree';

const params = (raw: Record<string, unknown> = {}): ScaleDegreeParams => gen.parse(raw);

function q(
  mode: Mode,
  tonic: string,
  keyMode: 'major' | 'minor',
  degree: number,
  pitch: string,
  raised = false,
  ask: 'name' | 'number' = 'name',
): Question<ScaleDegreeData> {
  return {
    id: 'x',
    generator: 'scaleDegree',
    mode,
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data: {
      key: key(tonic, keyMode),
      degree,
      raised,
      pitch: parsePitch(pitch),
      clef: 'treble',
      ask,
      choices: [],
    },
  };
}
const check = (question: Question<ScaleDegreeData>, answer: Answer) => gen.check(question, answer);

describe('scale-degree questions', () => {
  it('fills defaults', () => {
    expect(params()).toMatchObject({
      keyModes: ['major'],
      degrees: [1, 2, 3, 4, 5, 6, 7],
      ask: 'name',
    });
    expect(() => params({ degrees: [0, 1] })).toThrow();
  });

  it('read: names, with both 7ths in minor; or numbers', () => {
    const rng = createRng(1);
    let sawSubtonic = false;
    for (let i = 0; i < 60; i++) {
      const question = gen.generate(rng, params({ keyModes: ['minor'], degrees: [6, 7] }), 'read');
      expect(question.prompt.staff?.keySignature).toEqual(question.data.key);
      const labels =
        question.input.kind === 'choice' ? question.input.options.map((o) => o.label) : [];
      expect(labels).toEqual(['submediant', 'leading tone', 'subtonic']);
      if (question.data.degree === 7 && !question.data.raised) sawSubtonic = true;
    }
    expect(sawSubtonic).toBe(true);
    const num = gen.generate(rng, params({ ask: 'number', degrees: [1, 5] }), 'read');
    expect(num.input.kind === 'choice' && num.input.options).toEqual([
      { id: '1', label: '1̂', longLabel: '1, tonic' },
      { id: '5', label: '5̂', longLabel: '5, dominant' },
    ]);
  });

  it('hear and play: a cadence first; play asks for the degree', () => {
    const rng = createRng(2);
    const hear = gen.generate(rng, params({ keyModes: ['minor'], degrees: [7, 1] }), 'hear');
    expect(hear.prompt.context).toHaveLength(4);
    expect(hear.prompt.audio).toEqual([[pitchToMidi(hear.data.pitch)]]);
    // By ear, 7̂ in minor is the leading tone (the cadence uses it).
    if (hear.data.degree === 7) expect(hear.data.raised).toBe(true);
    const play = gen.generate(rng, params({ degrees: [5, 6] }), 'play');
    expect(play.prompt.audio).toEqual([]);
    expect(play.prompt.text).toMatch(
      /^After the cadence, play [56]̂ \(the (dominant|submediant)\) of its key, in any octave\.$/,
    );
    expect(play.input).toEqual({ kind: 'notes', count: 1 });
  });

  it('solves every mode', () => {
    const rng = createRng(3);
    for (const mode of gen.modes) {
      for (let i = 0; i < 30; i++) {
        const question = gen.generate(
          rng,
          params({
            keyModes: ['major', 'minor'],
            maxKeyAccidentals: 7,
            clefs: ['treble', 'bass', 'alto'],
          }),
          mode,
        );
        expect(check(question, gen.solve(question)).correct).toBe(true);
      }
    }
  });
});

describe('checking scale degrees', () => {
  it('names the degree with the scale up to it', () => {
    const question = q('read', 'Eb', 'major', 5, 'Bb4');
    expect(check(question, { kind: 'choice', id: '5' }).feedback.message).toBe(
      'Yes. B♭ is 5̂, the dominant, in E♭ major: E♭ F G A♭ B♭.',
    );
    const wrong = check(question, { kind: 'choice', id: '4' });
    expect(wrong.feedback.message).toMatch(/^It's the dominant, not the subdominant\./);
    expect(wrong.confusion).toEqual({
      topic: 'degree:major',
      expected: 'the dominant',
      given: 'the subdominant',
    });
  });

  it('tells the subtonic from the leading tone in minor', () => {
    const sub = q('read', 'A', 'minor', 7, 'G4');
    expect(check(sub, { kind: 'choice', id: '7s' }).feedback.message).toBe(
      'Yes. G is 7̂, the subtonic, in a minor: A B C D E F G. A whole step below the tonic, 7̂ is the subtonic.',
    );
    const lead = q('hear', 'A', 'minor', 7, 'G#4', true);
    expect(check(lead, { kind: 'choice', id: '1' }).feedback.message).toMatch(
      /^It's 7̂ \(leading tone\), not 1̂ \(tonic\)\. .*Raised a half step below the tonic, 7̂ is the leading tone\.$/,
    );
    expect(check(lead, { kind: 'choice', id: '7' }).feedback.context).toHaveLength(4);
  });

  it('play: any octave counts', () => {
    const question = q('play', 'D', 'major', 3, 'F#4');
    expect(check(question, { kind: 'notes', midis: [78] }).correct).toBe(true);
    const wrong = check(question, { kind: 'notes', midis: [67] });
    expect(wrong.feedback.message).toMatch(/^You played G\. F♯ is 3̂, the mediant, in D major/);
    expect(wrong.feedback.given?.columns[0]?.notes[0]?.mark).toBe('wrong');
    expect(check(question, { kind: 'notes', midis: [66, 69] }).feedback.message).toMatch(
      /^Play one note: 3̂\./,
    );
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => check(q('read', 'C', 'major', 1, 'C4'), { kind: 'staff', columns: [] })).toThrow();
  });
});
