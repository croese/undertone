/**
 * The components lesson MDX can use without importing them (passed to every lesson as `components`).
 * A lesson that uses a name not listed here fails to render; `lessons.test.tsx` renders every lesson, so
 * that shows up in CI.
 */
import type { MDXComponents } from 'mdx/types';
import { DeeperDive } from './DeeperDive';
import { Example } from './Example';
import { IntervalExplorer } from './IntervalExplorer';
import { Keys } from './Keys';
import { KeySignatureExplorer } from './KeySignatureExplorer';
import { NoteExplorer } from './NoteExplorer';
import { ScaleBuilder } from './ScaleBuilder';

export const LESSON_COMPONENTS: MDXComponents = {
  DeeperDive,
  Example,
  IntervalExplorer,
  Keys,
  KeySignatureExplorer,
  NoteExplorer,
  ScaleBuilder,
};
