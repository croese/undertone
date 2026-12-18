/// <reference types="node" />
/**
 * The melodies in the ch. 10–11 lessons (M8a) parse, fill their chords exactly, and, where a `MelodyExample` is
 * marked `nct`, every note reads as a chord tone or a named non-chord tone: none is left unexplained. Melody and
 * bass keep the part-writing rules the drill keeps (`outerVoiceFaults`: no parallel 5ths or octaves at a chord
 * change, the leading tone rising to the tonic at V→I, no melodic 7th).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { melodyTicks, parseMelody } from '../engine/melody';
import { harmonyBass, outerVoiceFaults, parseHarmony, readMelody } from '../engine/nct';
import { keyOf } from '../exercises/motives';

const lessonDir = join(process.cwd(), 'src/content/lessons');
const examples = ['ch10', 'ch11'].flatMap((chapter) =>
  readdirSync(join(lessonDir, chapter))
    .filter((f) => f.endsWith('.mdx'))
    .flatMap((f) =>
      [
        ...readFileSync(join(lessonDir, chapter, f), 'utf8').matchAll(/<MelodyExample\b[^>]*\/>/g),
      ].map((m) => ({ lesson: f, tag: m[0] })),
    ),
);

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

describe('lesson melodies', () => {
  it('finds the examples', () => {
    expect(examples.length).toBeGreaterThan(10);
  });

  it.each(examples.map((e) => [`${e.lesson}: ${attr(e.tag, 'caption') ?? ''}`, e.tag]))(
    '%s',
    (_name, tag) => {
      const key = keyOf(attr(tag, 'keyName') ?? '');
      const melody = parseMelody(attr(tag, 'melody') ?? '');
      const harmonyText = attr(tag, 'harmony');
      if (!harmonyText) return;
      const spans = parseHarmony(harmonyText, key);
      expect(spans.at(-1)?.end).toBe(melodyTicks(melody));
      const bassText = attr(tag, 'bass');
      const bass = bassText ? parseMelody(bassText) : harmonyBass(spans);
      expect(outerVoiceFaults(melody, bass, spans, key)).toEqual([]);
      if (!/\bnct\b/.test(tag)) return;
      const unexplained = readMelody(melody, spans, key)
        .map((r, i) => (r.kind === 'unexplained' ? i : -1))
        .filter((i) => i >= 0);
      expect(unexplained).toEqual([]);
    },
  );
});
