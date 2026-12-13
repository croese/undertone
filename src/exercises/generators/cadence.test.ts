import { pitchToMidi } from '../../engine/pitch';
import { augmentedSeconds, parallelPerfects } from '../../engine/voicing';
import { keyCadence } from './harmony';
import { allKeys } from '../../engine/key';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { type CadenceData, cadenceGenerator as gen, type CadenceParams } from './cadence';

const params = (raw: Record<string, unknown>): CadenceParams => gen.parse(raw);
const ALL = ['pac', 'iac', 'hc', 'pc', 'dc'];

function many(
  raw: Record<string, unknown>,
  n = 200,
  mode: 'read' | 'hear' = 'read',
): Question<CadenceData>[] {
  const rng = createRng(7);
  return Array.from({ length: n }, () => gen.generate(rng, params(raw), mode));
}

const tonicOnTop = (d: CadenceData) => {
  const top = d.voiced.at(-1)?.at(-1);
  return top?.letter === d.key.tonic.letter && top.accidental === d.key.tonic.accidental;
};

describe('cadence params', () => {
  it('needs at least two types', () => {
    expect(() => params({ types: ['pac'] })).toThrow();
    expect(params({ types: ['pac', 'hc'] })).toMatchObject({
      keyModes: ['major'],
      maxKeyAccidentals: 3,
    });
  });
});

describe('cadence questions', () => {
  it('builds each type the way the book defines it', () => {
    for (const question of many({ types: ALL, keyModes: ['major', 'minor'] })) {
      const d = question.data;
      const last = d.steps.at(-1);
      const before = d.steps.at(-2);
      expect(d.voiced.every((c) => c.length === 4)).toBe(true);
      switch (d.type) {
        case 'pac':
          expect([before, last]).toEqual([
            [5, 0],
            [1, 0],
          ]);
          expect(tonicOnTop(d)).toBe(true);
          break;
        case 'iac':
          expect(before?.[0]).toBe(5);
          expect(last).toEqual([1, 0]);
          if (d.imperfection === 'soprano') {
            expect(before?.[1]).toBe(0);
            expect(tonicOnTop(d)).toBe(false);
          } else expect(before?.[1]).toBe(1);
          break;
        case 'hc':
          expect(last).toEqual([5, 0]);
          break;
        case 'pc':
          expect([before, last]).toEqual([
            [4, 0],
            [1, 0],
          ]);
          break;
        case 'dc':
          expect([before, last]).toEqual([
            [5, 0],
            [6, 0],
          ]);
          break;
      }
    }
  });

  it('never has parallel 5ths or octaves, or augmented 2nds, in any type, key or mode', () => {
    const rng = createRng(11);
    const p = params({ types: ALL, keyModes: ['major', 'minor'], maxKeyAccidentals: 7 });
    let checked = 0;
    for (const mode of ['read', 'hear'] as const) {
      for (let n = 0; n < 1000; n++) {
        const { data } = gen.generate(rng, p, mode);
        const midis = data.voiced.map((c) => c.map(pitchToMidi));
        for (let i = 1; i < midis.length; i++) {
          const found =
            parallelPerfects(midis[i - 1] ?? [], midis[i] ?? []) +
            augmentedSeconds(data.voiced[i - 1] ?? [], data.voiced[i] ?? []);
          if (found > 0) {
            throw new Error(
              `Voice-leading fault in ${data.type} ${JSON.stringify(data.key)}: ${JSON.stringify(midis)}`,
            );
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });

  it('the key-setting cadence has no parallels in any key', () => {
    for (const k of [...allKeys('major'), ...allKeys('minor')]) {
      const c = keyCadence(k);
      for (let i = 1; i < c.length; i++)
        expect(parallelPerfects(c[i - 1] ?? [], c[i] ?? [])).toBe(0);
    }
  });

  it('read shows a grand staff in the key; hear plays the phrase', () => {
    const [read] = many({ types: ['pac', 'hc'] }, 1);
    expect(read?.prompt.staff).toMatchObject({ clef: 'grand', keySignature: read?.data.key });
    expect(read?.input.kind === 'choice' && read.input.options.map((o) => o.label)).toEqual([
      'Perfect authentic (PAC)',
      'Half (HC)',
    ]);
    const [hear] = many({ types: ['pac', 'hc'] }, 1, 'hear');
    expect(hear?.prompt.audio).toEqual(hear?.data.voiced.map((c) => c.map(pitchToMidi)));
    expect(hear?.prompt.staff).toBeUndefined();
  });

  it('solves its questions', () => {
    for (const question of many({ types: ALL }, 50)) {
      expect(gen.check(question, gen.solve(question)).correct).toBe(true);
    }
  });
});

describe('checking cadences', () => {
  function find(type: string, keyMode: 'major' | 'minor' = 'major', imperfection?: string) {
    const found = many({ types: ALL, keyModes: [keyMode] }, 400).find(
      (x) => x.data.type === type && (!imperfection || x.data.imperfection === imperfection),
    );
    if (!found) throw new Error(`no ${type}`);
    return found;
  }

  it('explains each type with its numerals', () => {
    const pac = find('pac');
    expect(gen.check(pac, { kind: 'choice', id: 'pac' }).feedback.message).toMatch(
      /^Yes\. I – (IV|ii⁶) – V – I: it ends V–I, both in root position, with the tonic \(.+\) on top\. That's a perfect authentic cadence\.$/,
    );
    const wrong = gen.check(pac, { kind: 'choice', id: 'iac' });
    expect(wrong.feedback.message).toMatch(
      /^It's a perfect authentic cadence \(PAC\), not an imperfect authentic cadence \(IAC\)\..*To tell PAC from IAC/,
    );
    expect(wrong.confusion).toEqual({
      topic: 'cadence',
      expected: 'Perfect authentic (PAC)',
      given: 'Imperfect authentic (IAC)',
    });
    expect(
      gen.check(find('iac', 'major', 'inversion'), { kind: 'choice', id: 'iac' }).feedback.message,
    ).toMatch(/V is inverted/);
    expect(
      gen.check(find('iac', 'major', 'soprano'), { kind: 'choice', id: 'iac' }).feedback.message,
    ).toMatch(/not the tonic/);
    expect(gen.check(find('dc'), { kind: 'choice', id: 'pac' }).feedback.message).toMatch(
      /V goes to vi instead of I.*listen for whether the bass goes home \(I\) or up a step \(vi\)/,
    );
    expect(gen.check(find('hc'), { kind: 'choice', id: 'pc' }).feedback.message).toMatch(
      /A half cadence ends on V/,
    );
    expect(gen.check(find('pc'), { kind: 'choice', id: 'pc' }).feedback.message).toMatch(
      /ends IV–I/,
    );
  });

  it('uses minor-key numerals in minor', () => {
    expect(gen.check(find('dc', 'minor'), { kind: 'choice', id: 'dc' }).feedback.message).toMatch(
      /V goes to VI instead of i/,
    );
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(find('pac'), { kind: 'notes', midis: [] })).toThrow();
  });
});
