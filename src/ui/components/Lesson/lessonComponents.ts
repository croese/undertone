/**
 * The components lesson MDX can use without importing them (passed to every lesson as `components`).
 * A lesson that uses a name not listed here fails to render; `lessons.test.tsx` renders every lesson, so
 * that shows up in CI.
 */
import type { MDXComponents } from 'mdx/types';
import { CadencePlayer } from './CadencePlayer';
import { ChordExplorer } from './ChordExplorer';
import { ChordNamer } from './ChordNamer';
import { DeeperDive } from './DeeperDive';
import { DiatonicChords } from './DiatonicChords';
import { Example } from './Example';
import { IntervalExplorer } from './IntervalExplorer';
import { Keys } from './Keys';
import { KeySignatureExplorer } from './KeySignatureExplorer';
import { NoteExplorer } from './NoteExplorer';
import { RhythmExample } from './RhythmExample';
import { ScaleBuilder } from './ScaleBuilder';
import { Metronome } from '../Rhythm/Metronome';

export const LESSON_COMPONENTS: MDXComponents = {
  CadencePlayer,
  ChordExplorer,
  ChordNamer,
  DeeperDive,
  DiatonicChords,
  Example,
  IntervalExplorer,
  Keys,
  KeySignatureExplorer,
  Metronome,
  NoteExplorer,
  RhythmExample,
  ScaleBuilder,
};
