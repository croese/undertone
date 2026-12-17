/// <reference types="node" />
/**
 * The counterpoint examples in chapter 30 (M7c) follow the rules they teach: a `<Counterpoint>` with `notes`
 * breaks no rule (no error or warning from the checker), unless it's marked `fix`, when it breaks one. The florid
 * (fifth-species) example fills its bars and is consonant on every downbeat.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  checkCounterpoint,
  counterpointErrors,
  isConsonant,
  slotCount,
  type Species,
} from '../engine/counterpoint';
import { intervalBetween } from '../engine/interval';
import { parsePitch } from '../engine/pitch';
import { cantusFirmus } from '../exercises/cantusFirmi';

const dir = join(process.cwd(), 'src/content/lessons/ch30');
const examples = readdirSync(dir)
  .filter((f) => f.endsWith('.mdx'))
  .flatMap((f) =>
    [...readFileSync(join(dir, f), 'utf8').matchAll(/<Counterpoint\b[^>]*\/>/g)].map((m) => {
      const tag = m[0];
      return {
        lesson: f,
        cf: /\bcf="([^"]+)"/.exec(tag)?.[1] ?? '',
        species: Number(/\bspecies=\{(\d)\}/.exec(tag)?.[1] ?? '1'),
        below: /\bbelow\b/.test(tag),
        fix: /\bfix\b/.test(tag),
        notes: /\bnotes="([^"]+)"/.exec(tag)?.[1],
      };
    }),
  );

describe('chapter 30 counterpoint examples', () => {
  it('finds the examples', () => {
    expect(examples.filter((e) => e.notes).length).toBeGreaterThanOrEqual(10);
  });

  it.each(
    examples
      .filter((e) => e.notes && e.species <= 4)
      .map((e) => [`${e.lesson} ${e.notes ?? ''}`, e] as const),
  )('%s', (_name, e) => {
    const cf = cantusFirmus(e.cf);
    if (!cf) throw new Error(`no c.f. ${e.cf}`);
    const ex = { cf: cf.notes, mode: cf.mode, species: e.species as Species, cfAbove: e.below };
    const line = (e.notes ?? '').split(' ').map(parsePitch);
    expect(line).toHaveLength(slotCount(ex.species, cf.notes.length));
    const found = checkCounterpoint(ex, line);
    if (e.fix) expect(counterpointErrors(found)).toHaveLength(1);
    else expect(found.map((v) => v.message)).toEqual([]);
  });

  it('the florid example fills every bar and is consonant on each downbeat', () => {
    const florid = examples.filter((e) => e.species === 5);
    expect(florid.length).toBeGreaterThan(0);
    for (const e of florid) {
      const cf = cantusFirmus(e.cf);
      if (!cf) throw new Error(e.cf);
      const beats = { w: 4, h: 2, q: 1 } as const;
      let beat = 0;
      const tokens = (e.notes ?? '').split(' ');
      tokens.forEach((token, i) => {
        const [pitch = '', value = 'w'] = token.split('/');
        if (beat % 4 === 0) {
          const against = cf.notes[beat / 4];
          if (!against) throw new Error('too long');
          // A tied note over the barline may be a suspension; every other downbeat is consonant.
          const tied = /~$/.test(tokens[i - 1] ?? '');
          if (!tied)
            expect(isConsonant(intervalBetween(parsePitch(pitch), against)), token).toBe(true);
        }
        beat += beats[value.replace('~', '') as keyof typeof beats];
      });
      expect(beat).toBe(cf.notes.length * 4);
    }
  });
});
