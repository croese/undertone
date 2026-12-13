import { formatKey, key, keyId, signatureCount } from '../../engine/key';
import { keySignatureLayout } from '../../engine/notation';
import { createRng } from '../framework/rng';
import type { CheckResult, Mode, PlacedAccidental, Question } from '../framework/types';
import {
  explainSignature,
  type KeySignatureData,
  keySignatureGenerator as gen,
  type KeySignatureParams,
} from './keySignature';

const params = (raw: Record<string, unknown> = {}): KeySignatureParams => gen.parse(raw);

function q(
  mode: Mode,
  tonic: string,
  keyMode: 'major' | 'minor' = 'major',
  clef: KeySignatureData['clef'] = 'treble',
): Question<KeySignatureData> {
  const k = key(tonic, keyMode);
  return {
    id: 'x',
    generator: 'keySignature',
    mode,
    prompt: { text: '' },
    input:
      mode === 'write'
        ? { kind: 'keySignature', clef, maxAccidentals: 7 }
        : { kind: 'choice', options: [] },
    data: { key: k, clef, choices: [k] },
  };
}

/** The correct placement for a key, optionally changed. */
const layout = (
  tonic: string,
  clef: KeySignatureData['clef'] = 'treble',
  keyMode: 'major' | 'minor' = 'major',
): PlacedAccidental[] =>
  keySignatureLayout(key(tonic, keyMode), clef).map(({ position, accidental }) => ({
    position,
    accidental,
  }));

const write = (
  question: Question<KeySignatureData>,
  accidentals: PlacedAccidental[],
): CheckResult => gen.check(question, { kind: 'keySignature', accidentals });

describe('key signature params', () => {
  it('fills defaults and rejects bad values', () => {
    expect(params()).toEqual({ keyModes: ['major'], maxSharps: 7, maxFlats: 7, clefs: ['treble'] });
    expect(() => params({ maxSharps: 8 })).toThrow();
  });
});

describe('key signature questions', () => {
  it('keeps keys within the sharps and flats allowed', () => {
    const rng = createRng(1);
    for (let i = 0; i < 100; i++) {
      const { data } = gen.generate(rng, params({ maxSharps: 2, maxFlats: 3 }), 'read');
      expect(signatureCount(data.key)).toBeGreaterThanOrEqual(-3);
      expect(signatureCount(data.key)).toBeLessThanOrEqual(2);
    }
  });

  it('read: shows the signature and offers the answer with its 5 nearest neighbours', () => {
    const rng = createRng(2);
    for (let i = 0; i < 50; i++) {
      const question = gen.generate(rng, params({ keyModes: ['minor'] }), 'read');
      expect(question.prompt.staff).toEqual({
        clef: 'treble',
        keySignature: question.data.key,
        columns: [],
      });
      expect(question.prompt.text).toBe('Which minor key has this key signature?');
      const ids = question.input.kind === 'choice' ? question.input.options.map((o) => o.id) : [];
      expect(ids).toHaveLength(6);
      expect(ids).toContain(keyId(question.data.key));
      const counts = question.data.choices.map(signatureCount);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
    }
  });

  it('write: asks for a signature in the clef', () => {
    const question = gen.generate(createRng(3), params({ clefs: ['alto'] }), 'write');
    expect(question.prompt.text).toBe(
      `Write the key signature of ${formatKey(question.data.key)} (alto clef).`,
    );
    expect(question.input).toEqual({ kind: 'keySignature', clef: 'alto', maxAccidentals: 7 });
  });

  it('solves every mode in every clef', () => {
    const rng = createRng(4);
    for (const mode of gen.modes) {
      for (let i = 0; i < 40; i++) {
        const question = gen.generate(
          rng,
          params({ keyModes: ['major', 'minor'], clefs: ['treble', 'bass', 'alto', 'tenor'] }),
          mode,
        );
        expect(gen.check(question, gen.solve(question)).correct).toBe(true);
      }
    }
  });
});

describe('explaining key signatures', () => {
  it('uses the rule the book teaches for each kind of signature', () => {
    expect(explainSignature(key('C', 'major'))).toBe('No sharps or flats is C major.');
    expect(explainSignature(key('E', 'major'))).toBe(
      '4 sharps (F♯ C♯ G♯ D♯) is E major: the last sharp, D♯, is the 7th note, a half step below the key note.',
    );
    expect(explainSignature(key('F', 'major'))).toBe(
      '1 flat (B♭) is F major (one flat is the one to remember).',
    );
    expect(explainSignature(key('Ab', 'major'))).toBe(
      '4 flats (B♭ E♭ A♭ D♭) is A♭ major: the second-to-last flat, A♭, names the key.',
    );
    expect(explainSignature(key('B', 'minor'))).toBe(
      '2 sharps (F♯ C♯) is D major: the last sharp, C♯, is the 7th note, a half step below the key note; its relative minor, a minor 3rd lower, is b minor.',
    );
  });
});

describe('checking key signatures', () => {
  it('read: names the right key and logs the confusion', () => {
    const question = q('read', 'D');
    expect(gen.check(question, { kind: 'choice', id: keyId(key('D', 'major')) }).correct).toBe(
      true,
    );
    const wrong = gen.check(question, { kind: 'choice', id: keyId(key('A', 'major')) });
    expect(wrong.feedback.message).toMatch(/^It's D major, not A major\. 2 sharps/);
    expect(wrong.confusion).toEqual({
      topic: 'keySignature',
      expected: 'D major',
      given: 'A major',
    });
    expect(wrong.feedback.audio).toEqual([]);
  });

  it('write: accepts the standard layout in every clef', () => {
    for (const clef of ['treble', 'bass', 'alto', 'tenor'] as const) {
      expect(write(q('write', 'C#', 'major', clef), layout('C#', clef)).correct).toBe(true);
      expect(write(q('write', 'Cb', 'major', clef), layout('Cb', clef)).correct).toBe(true);
    }
    expect(write(q('write', 'C'), []).feedback.message).toBe(
      'Yes: C major has no sharps or flats.',
    );
  });

  it('write: says which rule is broken first', () => {
    const a = q('write', 'A');
    const right = layout('A');
    expect(write(q('write', 'C'), right).feedback.message).toBe(
      'The key of C major has no sharps or flats: leave the signature empty.',
    );
    expect(
      write(
        a,
        right.map((x) => ({ ...x, accidental: -1 })),
      ).feedback.message,
    ).toBe('The key of A major uses sharps (F♯ C♯ G♯), not flats.');
    expect(write(a, right.slice(0, 2)).feedback.message).toBe(
      'The key of A major has 3 sharps (F♯ C♯ G♯); you wrote 2. Next comes G♯.',
    );
    const swapped = [right[0], right[2], right[1]] as PlacedAccidental[];
    expect(write(a, swapped).feedback.message).toBe(
      'Sharps always come in the order F C G D A E B: sharp 2 is C♯, not G♯.',
    );
    // F♯ an octave low, on the 1st space instead of the 5th line.
    const low = [{ position: -3, accidental: 1 }, ...right.slice(1)];
    expect(write(a, low).feedback.message).toBe(
      'F♯ is right, but in a treble-clef key signature it goes on the 5th line (top), not the 1st space.',
    );
    const extra = [...right, layout('E')[3] as PlacedAccidental];
    expect(write(a, extra).feedback.message).toBe(
      'The key of A major has only 3 sharps (F♯ C♯ G♯).',
    );
    expect(write(a, []).confusion).toEqual({
      topic: 'keySignature',
      expected: 'A major',
      given: 'nothing',
    });
  });

  it('write: explains a correct minor signature via its relative major', () => {
    const result = write(q('write', 'G', 'minor'), layout('G', 'treble', 'minor'));
    expect(result.feedback.message).toMatch(/^Yes: B♭ E♭\. 2 flats .* is B♭ major.*is g minor\.$/);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(q('read', 'C'), { kind: 'notes', midis: [] })).toThrow();
  });
});
