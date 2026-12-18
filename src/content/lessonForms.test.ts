/// <reference types="node" />
/**
 * The forms in the ch. 12–13 lessons (M8b): every `PhraseDiagram` builds, keeps the drill's part-writing rules
 * (`pieceProblems`), and, with two phrases or more, makes one of the book's forms; every `PopSketch` builds in its
 * key and is the form it shows.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPhrases } from '../engine/phrase';
import { keyOf } from '../exercises/motives';
import { buildPiece, parseSpecs, pieceProblems } from '../exercises/phrases';
import { buildSketch, SKETCHES } from '../exercises/popSketch';
import type { PopForm } from '../engine/popForm';

const lessonDir = join(process.cwd(), 'src/content/lessons');
const tags = (chapter: string, name: string) =>
  readdirSync(join(lessonDir, chapter))
    .filter((f) => f.endsWith('.mdx'))
    .flatMap((f) =>
      [
        ...readFileSync(join(lessonDir, chapter, f), 'utf8').matchAll(
          new RegExp(`<${name}\\b[^>]*/>`, 'g'),
        ),
      ].map((m) => ({ lesson: f, tag: m[0] })),
    );
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

describe('lesson forms', () => {
  const diagrams = tags('ch13', 'PhraseDiagram');
  const sketches = tags('ch12', 'PopSketch');

  it('finds the examples', () => {
    expect(diagrams.length).toBeGreaterThanOrEqual(15);
    expect(sketches.length).toBeGreaterThanOrEqual(7);
  });

  it.each(diagrams.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const piece = buildPiece(
      parseSpecs(attr(tag, 'phrases') ?? ''),
      keyOf(attr(tag, 'keyName') ?? ''),
      {
        elide: /\belide\b/.test(tag),
      },
    );
    expect(pieceProblems(piece)).toEqual([]);
    if (piece.phrases.length > 1)
      expect(classifyPhrases(piece.phrases.map((p) => p.info))).not.toBeNull();
  });

  it.each(sketches.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const form = attr(tag, 'form') as PopForm | undefined;
    const text = attr(tag, 'sketch') ?? (form ? SKETCHES[form][0] : '');
    const sketch = buildSketch(text ?? '', keyOf(attr(tag, 'keyName') ?? 'C major'));
    if (form) expect(sketch.form).toBe(form);
    expect(sketch.sections.length).toBeGreaterThan(0);
  });
});
