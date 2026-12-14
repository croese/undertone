/**
 * Lesson text: the MDX files in `lessons/chNN/<lesson id>.mdx`, compiled to React components by the MDX
 * plugin (vite.config.ts). Each is loaded on demand (`import.meta.glob`, lazy), so every lesson is its own
 * small chunk and the course map loads none of them. `curriculum.test.ts` checks that every lesson has a
 * file and every file a lesson.
 */
import type { MDXContent } from 'mdx/types';
import type { Lesson } from './curriculum';

export type LessonModule = { default: MDXContent };

const files = import.meta.glob<LessonModule>('./lessons/*/*.mdx');

export function lessonPath(lesson: Pick<Lesson, 'id' | 'chapter'>): string {
  return `./lessons/ch${String(lesson.chapter).padStart(2, '0')}/${lesson.id}.mdx`;
}

const loading = new Map<string, Promise<LessonModule>>();

/**
 * The lesson's text module, loading it once: the same promise every time, as React's `use()` needs. Null
 * if there's no file for it.
 */
export function loadLesson(lesson: Pick<Lesson, 'id' | 'chapter'>): Promise<LessonModule> | null {
  const path = lessonPath(lesson);
  const cached = loading.get(path);
  if (cached) return cached;
  const load = files[path];
  if (!load) return null;
  const promise = load();
  loading.set(path, promise);
  return promise;
}

/** Every lesson file found (for tests). */
export const LESSON_FILES: readonly string[] = Object.keys(files);
