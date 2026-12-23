import {
  formatKey,
  keyId,
  parallelKey,
  parseKeyId,
  relativeKey,
  signatureCount,
} from '../../engine/key';
import { keySignatureLayout } from '../../engine/notation';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import { type KeyRelationData, keyRelationGenerator as gen } from './keyRelation';

const many = (params: object, mode: Mode) =>
  Array.from({ length: 300 }, (_, seed) => gen.generate(createRng(seed), gen.parse(params), mode));

function asked(relation: 'relative' | 'parallel', from: string): Question<KeyRelationData> {
  const k = parseKeyId(from);
  return {
    id: 'x',
    generator: 'keyRelation',
    mode: 'read',
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data: {
      relation,
      from: k,
      to: relation === 'relative' ? relativeKey(k) : parallelKey(k),
      clef: 'treble',
      choices: [],
    },
  };
}
const choose = (q: Question<KeyRelationData>, id: string) => gen.check(q, { kind: 'choice', id });
const write = (q: Question<KeyRelationData>, signatureOf: string) =>
  gen.check(q, {
    kind: 'keySignature',
    accidentals: keySignatureLayout(parseKeyId(signatureOf), 'treble'),
  });

describe('relative and parallel key questions', () => {
  it.each(['read', 'write'] as const)('stays in range and solves every question (%s)', (mode) => {
    for (const max of [3, 4, 7]) {
      const seen = new Set<string>();
      for (const q of many({ maxAccidentals: max }, mode)) {
        const { relation, from, to } = q.data;
        seen.add(`${relation} ${from.mode}`);
        expect(from.mode).not.toBe(to.mode);
        if (relation === 'relative') expect(signatureCount(from)).toBe(signatureCount(to));
        else expect(from.tonic).toEqual(to.tonic);
        expect(Math.abs(signatureCount(from))).toBeLessThanOrEqual(max);
        expect(Math.abs(signatureCount(to))).toBeLessThanOrEqual(max);
        expect(gen.check(q, gen.solve(q)).correct, q.id).toBe(true);
      }
      expect(seen.size).toBe(4);
    }
  });

  it('offers four different keys of the right mode, with the other relation among them', () => {
    const places = new Set<number>();
    for (const q of many({ maxAccidentals: 7 }, 'read')) {
      const { choices, from, to, relation } = q.data;
      const ids = choices.map(keyId);
      expect(new Set(ids).size).toBe(4);
      expect(choices.every((k) => k.mode === to.mode)).toBe(true);
      places.add(ids.indexOf(keyId(to)));
      const other = relation === 'relative' ? parallelKey(from) : relativeKey(from);
      expect(ids.includes(keyId(other)), q.id).toBe(Math.abs(signatureCount(other)) <= 7);
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });

  it('says what it asks, and never shows the given key', () => {
    const q = many({ relations: ['parallel'], keyModes: ['major'] }, 'write')[0];
    expect(q?.prompt).toEqual({
      text: `Write the key signature of the parallel minor of ${formatKey((q as Question<KeyRelationData>).data.from)} (treble clef).`,
    });
  });
});

describe('checking relative and parallel keys', () => {
  it('explains the way from one key to the other', () => {
    expect(choose(asked('relative', 'E♭-major'), 'C-minor').feedback.message).toBe(
      'Yes: c minor. Relative keys share a signature: go down three half steps and three letters from the major tonic, E♭–D–C.',
    );
    expect(choose(asked('relative', 'F♯-minor'), 'A-major').feedback.message).toMatch(
      /go up three half steps and three letters from the minor tonic, F♯–G♯–A\.$/,
    );
    expect(choose(asked('parallel', 'D-major'), 'D-minor').feedback.message).toBe(
      'Yes: d minor. Parallel keys share a tonic, and the minor key has three more flats or three fewer sharps: D major has 2 sharps, d minor 1 flat.',
    );
  });

  it('names the mix-up behind a wrong key', () => {
    const wrong = choose(asked('relative', 'C-major'), 'C-minor');
    expect(wrong.feedback.message).toMatch(
      /^It's a minor, not c minor\. c minor is the parallel minor: same tonic, different signature\./,
    );
    expect(wrong.confusion).toEqual({
      topic: 'keyRelation',
      expected: 'a minor',
      given: 'c minor',
    });
    expect(choose(asked('parallel', 'C-minor'), 'E♭-major').feedback.message).toMatch(
      /E♭ major is the relative major: same signature, different tonic\./,
    );
    expect(choose(asked('relative', 'D♭-major'), 'A♯-minor').feedback.message).toMatch(
      /^It's b♭ minor, not a♯ minor\. a♯ minor sounds the same, but it's written with 7 sharps\./,
    );
  });

  it('tells the wrong relation from a wrong signature', () => {
    const parallel = asked('parallel', 'D-major');
    expect(write(parallel, 'D-minor').feedback.message).toMatch(
      /^Yes: B♭\. d minor is the parallel minor of D major\./,
    );
    const same = write(parallel, 'D-major');
    expect(same.feedback.message).toMatch(
      /^That's the signature of D major itself, which its relative minor shares\. d minor is/,
    );
    expect(same.confusion?.given).toBe('b minor');
    expect(write(asked('relative', 'D-major'), 'D-minor').feedback.message).toMatch(
      /^That's the signature of d minor, the parallel minor\. b minor is the relative minor of D major\./,
    );
    expect(write(parallel, 'G-minor').feedback.message).toMatch(
      /^d minor is the parallel minor of D major\. The key of d minor has only 1 flat \(B♭\)\./,
    );
  });

  it('accepts an empty signature where there is nothing to write', () => {
    expect(write(asked('parallel', 'A-major'), 'C-major').feedback.message).toMatch(
      /^Yes: an empty signature\. a minor is the parallel minor of A major\./,
    );
    // D♭ major has no parallel minor to compare a wrong answer with.
    expect(write(asked('relative', 'D♭-major'), 'C-major').correct).toBe(false);
  });
});
