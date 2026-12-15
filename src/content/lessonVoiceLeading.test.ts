/// <reference types="node" />
/**
 * The four-part examples in the harmony lessons (ch. 9 and 16–21) follow the part-writing rules they
 * teach (book ch. 26): no parallel 5ths or octaves, no augmented 2nd in a voice. Pop examples that plane
 * on purpose (§9.6) are allowed.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseColumns } from '../ui/components/Lesson/notesText';
import { pitchToMidi } from '../engine/pitch';
import { augmentedSeconds, parallelPerfects } from '../engine/voicing';

const lessonDir = join(process.cwd(), 'src/content/lessons');
const lessons: Record<string, string> = Object.fromEntries(
  ['ch09', 'ch16', 'ch17', 'ch18', 'ch19', 'ch20', 'ch21'].flatMap((chapter) =>
    readdirSync(join(lessonDir, chapter))
      .filter((f) => f.endsWith('.mdx'))
      .map((f) => [`${chapter}/${f}`, readFileSync(join(lessonDir, chapter, f), 'utf8')]),
  ),
);

/** Lessons whose examples move in parallel on purpose: chords planing in popular music. */
const PLANING = new Set(['subtonic-in-pop', 'i-vii-vi-vii']);

interface Found {
  lesson: string;
  example: string;
  notes: string;
}

const examples: Found[] = Object.entries(lessons).flatMap(([path, text]) => {
  const lesson = /([^/]+)\.mdx$/.exec(path)?.[1] ?? path;
  return [...text.matchAll(/<Example\b[^>]*?\bnotes="([^"]+)"[^>]*?\/>/g)].map((m) => ({
    lesson,
    example: /caption="([^"]*)"/.exec(m[0])?.[1] ?? m[0].slice(0, 60),
    notes: m[1] ?? '',
  }));
});

describe('harmony lesson examples', () => {
  it('finds the examples', () => {
    expect(Object.keys(lessons).length).toBeGreaterThanOrEqual(34);
    expect(examples.length).toBeGreaterThan(20);
  });

  it('have no parallel 5ths or octaves and no augmented 2nds', () => {
    const problems: string[] = [];
    for (const { lesson, example, notes } of examples) {
      if (PLANING.has(lesson)) continue;
      const columns = parseColumns(notes);
      for (let i = 1; i < columns.length; i++) {
        const [a = [], b = []] = [columns[i - 1], columns[i]];
        // Part writing needs the same voices in both chords; melodies and changing textures are skipped.
        if (a.length < 2 || a.length !== b.length) continue;
        const parallels = parallelPerfects(a.map(pitchToMidi), b.map(pitchToMidi));
        const aug = augmentedSeconds(a, b);
        if (parallels + aug > 0) {
          problems.push(
            `${lesson} "${example}", chords ${String(i)}→${String(i + 1)}: ${String(parallels)} parallel(s), ${String(aug)} augmented 2nd(s)`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
