/// <reference types="node" />
/**
 * The forms in the ch. 12–13 lessons (M8b): every `PhraseDiagram` builds, keeps the drill's part-writing rules
 * (`pieceProblems`), and, with two phrases or more, makes one of the book's forms; every `PopSketch` builds in its
 * key and is the form it shows. The ch. 24–25 lessons (M8d): every `FormPiece` names a piece that builds without
 * problems in its key (and a quiz's caption talks only about what it shows), and every `WorkTimeline` a named work
 * whose spans fit their rows.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPhrases } from '../engine/phrase';
import { keyOf } from '../exercises/motives';
import { buildPiece, parseSpecs, pieceProblems } from '../exercises/phrases';
import { buildSketch, SKETCHES } from '../exercises/popSketch';
import type { PopForm } from '../engine/popForm';
import { buildForm, formProblems } from '../exercises/forms';
import { formPiece, namedWork } from './forms';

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

  const pieces = [...tags('ch24', 'FormPiece'), ...tags('ch25', 'FormPiece')];
  const works = [...tags('ch24', 'WorkTimeline'), ...tags('ch25', 'WorkTimeline')];

  it('finds the ch. 24–25 examples', () => {
    expect(pieces.length).toBeGreaterThanOrEqual(25);
    expect(works.length).toBeGreaterThanOrEqual(5);
  });

  it.each(pieces.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const data = formPiece(attr(tag, 'piece') ?? '');
    if (!data) throw new Error(`no piece in ${tag}`);
    expect(formProblems(buildForm(data.text, keyOf(attr(tag, 'keyName') ?? 'C major')))).toEqual(
      [],
    );
  });

  // A small form's quiz numbers its phrases as played unless numbered="sections"; its caption mustn't talk about
  // sections it doesn't show (PR 23 follow-up). `numbered` only goes on a small form's quiz.
  it.each(pieces.map((d) => [d.lesson, d.tag]))('the caption fits what %s shows: %s', (_, tag) => {
    const large = !!formPiece(attr(tag, 'piece') ?? '')?.large;
    const quiz = /\bquiz\b/.test(tag);
    const numbered = attr(tag, 'numbered');
    if (numbered !== undefined) {
      expect(numbered).toMatch(/^(phrases|sections)$/);
      expect(quiz && !large, 'numbered is for a small form’s quiz').toBe(true);
    }
    if (quiz && !large && numbered !== 'sections')
      expect(attr(tag, 'caption') ?? '').not.toMatch(
        /\bsection|repeat sign|cadences? (?:is|are) shown/i,
      );
  });

  it.each(works.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const work = namedWork(attr(tag, 'work') ?? '');
    if (!work) throw new Error(`no work in ${tag}`);
    for (const row of ['sections', 'themes'] as const) {
      const spans = work.sections.filter((s) => s.row === row);
      spans.forEach((s, i) => {
        expect(s.from).toBeLessThanOrEqual(s.to);
        // In order, not overlapping.
        expect(s.from).toBeGreaterThan(spans[i - 1]?.to ?? 0);
      });
    }
  });
});
