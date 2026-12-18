/// <reference types="node" />
/**
 * The examples in the ch. 14–15 lessons (M8c): every `PatternPlayer` names real patterns and a progression and
 * builds in its key; every `ContrastExample` names a contrast tune, its settings are real words, and each section
 * after the first changes something. A quiz caption that counts the changes ("Two things", "Three elements")
 * must match.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACCOMPANIMENT_IDS, type AccompanimentId } from '../engine/texture';
import {
  changedElements,
  CONTRAST_TUNES,
  contrastPlayback,
  contrastTune,
  parseSections,
} from '../exercises/contrast';
import { keyOf } from '../exercises/motives';
import { textureExample } from '../exercises/textures';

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

const COUNTS: Record<string, number> = { two: 2, three: 3, four: 4 };

describe('lesson textures and contrasts', () => {
  const players = tags('ch14', 'PatternPlayer');
  const contrasts = tags('ch15', 'ContrastExample');

  it('finds the examples', () => {
    expect(players.length).toBeGreaterThanOrEqual(15);
    expect(contrasts.length).toBeGreaterThanOrEqual(10);
  });

  it.each(players.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const ids = (attr(tag, 'patterns') ?? attr(tag, 'pattern') ?? '').split(' ').filter(Boolean);
    expect(ids.length).toBeGreaterThan(0);
    const k = keyOf(attr(tag, 'keyName') ?? 'C major');
    for (const id of ids) {
      expect(ACCOMPANIMENT_IDS).toContain(id);
      const ex = textureExample(id as AccompanimentId, attr(tag, 'progression') ?? 'axis', k);
      expect(ex.sound.length).toBeGreaterThan(0);
      expect(ex.lines.length).toBeGreaterThan(0);
    }
  });

  it.each(contrasts.map((d) => [d.lesson, d.tag]))('%s: %s', (_, tag) => {
    const tune = attr(tag, 'tune') ?? '';
    expect(CONTRAST_TUNES).toContain(tune);
    const sections = parseSections(attr(tag, 'sections') ?? '');
    expect(sections.length).toBeGreaterThanOrEqual(2);
    for (const [i, s] of sections.entries())
      if (i > 0)
        expect(changedElements(sections[i - 1]?.settings ?? s.settings, s.settings)).not.toEqual(
          [],
        );
    const played = contrastPlayback(
      contrastTune(tune, keyOf(attr(tag, 'keyName') ?? 'C major')),
      sections,
    );
    expect(played.notes.length).toBeGreaterThan(0);
    const count = /\b(Two|Three|Four) (?:things|elements)\b/i.exec(attr(tag, 'caption') ?? '');
    const [a, b] = sections;
    if (count?.[1] && a && b && sections.length === 2)
      expect(changedElements(a.settings, b.settings)).toHaveLength(
        COUNTS[count[1].toLowerCase()] ?? -1,
      );
  });
});
