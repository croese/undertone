/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { DRILLS, drillById } from '../exercises/drills';
import {
  CHAPTERS,
  chapterByNumber,
  LESSONS,
  lessonById,
  lessonOfSection,
  lessonsOfChapter,
  neighbours,
} from './curriculum';
import { LESSON_FILES, lessonPath, loadLesson } from './lessonContent';
import { READING } from './reading';

describe('curriculum', () => {
  it('lists every chapter of the book once, in order', () => {
    expect(CHAPTERS.map((c) => c.number)).toEqual(Array.from({ length: 35 }, (_, i) => i + 1));
    for (const c of CHAPTERS)
      expect(c.bookUrl).toMatch(/^https:\/\/musictheory\.pugetsound\.edu\/mt21c\//);
  });

  it('has unique lesson ids, in course order, each in a chapter that exists', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    const order = LESSONS.map((l) => l.chapter);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const l of LESSONS) {
      expect(chapterByNumber(l.chapter)).toBeDefined();
      expect(l.id).toMatch(/^[a-z0-9-]+$/);
      for (const s of l.sections) expect(s.number.startsWith(`${String(l.chapter)}.`)).toBe(true);
    }
  });

  it('has a text file for every lesson, and a lesson for every file', () => {
    expect([...LESSON_FILES].sort()).toEqual(LESSONS.map(lessonPath).sort());
    expect(loadLesson({ id: 'nope', chapter: 1 })).toBeNull();
  });

  it('lessons stand alone: none sends the reader to “the book”', () => {
    const found = LESSONS.flatMap((l) => {
      const chapter = String(l.chapter).padStart(2, '0');
      const text = readFileSync(`src/content/lessons/ch${chapter}/${l.id}.mdx`, 'utf8');
      // Footnotes credit sources by name, and may mention one again as a book.
      const body = text.replace(/^\[\^[^\]]+\]:.*(?:\n[ \t]+.*)*/gm, '');
      return [...body.matchAll(/.*\bthe book(?:['’]s)?\b.*/gi)].map((m) => `${l.id}: ${m[0]}`);
    });
    expect(found).toEqual([]);
  });

  it('every try-it uses a drill that exists, in a mode and level it has', () => {
    for (const l of LESSONS) {
      const drill = drillById(l.tryIt.drill);
      expect(drill, l.id).toBeDefined();
      expect(drill?.modes, l.id).toContain(l.tryIt.mode);
      expect(drill?.tiers[l.tryIt.tier], l.id).toBeDefined();
      expect(READING[l.reading].length).toBeGreaterThan(0);
    }
  });

  it('gives every drill in a chapter with lessons a lesson', () => {
    const withLessons = new Set(LESSONS.map((l) => l.chapter));
    for (const d of DRILLS.filter((x) => withLessons.has(x.chapter))) {
      expect(lessonOfSection(d.section), d.id).toBeDefined();
    }
  });

  it('an extra lesson, not in the book, has the drills numbered by its chapter alone (M10)', () => {
    const extras = LESSONS.filter((l) => l.sections.length === 0);
    expect(extras.map((l) => l.id)).toEqual(['harmonic-dictation']);
    expect(lessonOfSection('9')?.id).toBe('harmonic-dictation');
    expect(lessonOfSection('9.8')?.id).toBe('i-vii-vi-vii');
    expect(lessonOfSection('10')).toBeUndefined();
    const chapter9 = DRILLS.filter((d) => d.chapter === 9).map((d) => d.id);
    expect(chapter9.at(-1)).toBe('harmony.dictation');
  });

  it('finds lessons and neighbours', () => {
    const first = LESSONS[0];
    expect(first && lessonById(first.id)).toBe(first);
    expect(lessonById('nope')).toBeUndefined();
    expect(first && neighbours(first.id).previous).toBeUndefined();
    expect(first && neighbours(first.id).next).toBe(LESSONS[1]);
    expect(neighbours('nope')).toEqual({});
    for (const c of CHAPTERS) expect(lessonsOfChapter(c.number), c.title).not.toEqual([]);
    expect(lessonsOfChapter(10).map((l) => l.id)).toContain('suspensions');
  });
});
