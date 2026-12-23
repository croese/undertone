/**
 * The components lesson MDX can use without importing them (passed to every lesson as `components`).
 * A lesson that uses a name not listed here fails to render; `lessons.test.tsx` renders every lesson, so
 * that shows up in CI.
 */
import type { MDXComponents } from 'mdx/types';
import { AugmentedSixthBuilder } from './AugmentedSixthBuilder';
import { CadencePlayer } from './CadencePlayer';
import { ChordExplorer } from './ChordExplorer';
import { ChordNamer } from './ChordNamer';
import { ConductingPatterns } from './ConductingPatterns';
import { Counterpoint } from './Counterpoint';
import { DeeperDive } from './DeeperDive';
import { DiatonicChords } from './DiatonicChords';
import { Example } from './Example';
import { FigureConverter } from './FigureConverter';
import { FormPiece } from './FormPiece';
import { FugueAnswer } from './FugueAnswer';
import { HarmonicFlowchart } from './HarmonicFlowchart';
import { IntervalExplorer } from './IntervalExplorer';
import { InventionExposition } from './InventionExposition';
import { JazzChordExplorer } from './JazzChordExplorer';
import { JazzChords } from './JazzChords';
import { JazzVoicings } from './JazzVoicings';
import { PitchClassSets, SetClassTable } from './PitchClassSets';
import { PolychordBuilder } from './PolychordBuilder';
import { SignatureClefs } from './SignatureClefs';
import { StackBuilder } from './StackBuilder';
import { Planing } from './Planing';
import { JazzScales } from './JazzScales';
import { ChordScaleExplorer } from './ChordScaleExplorer';
import { BebopBlocks } from './BebopBlocks';
import { Keys } from './Keys';
import { MarkedExample } from './MarkedExample';
import { MelodyExample } from './MelodyExample';
import { KeySignatureExplorer } from './KeySignatureExplorer';
import { MixturePalette } from './MixturePalette';
import { MotiveTransformer } from './MotiveTransformer';
import { MultiBarRest } from './MultiBarRest';
import { NeapolitanExplorer } from './NeapolitanExplorer';
import { NoteExplorer } from './NoteExplorer';
import { PartWriting } from './PartWriting';
import { PhraseDiagram } from './PhraseDiagram';
import { PivotFinder } from './PivotFinder';
import { ProseTable } from './ProseTable';
import { PopSketch } from './PopSketch';
import { PatternPlayer } from './PatternPlayer';
import { ContrastExample } from './ContrastExample';
import { RhythmExample } from './RhythmExample';
import { ScaleBuilder } from './ScaleBuilder';
import { ToneRow } from './ToneRow';
import { PhasePlayer, ProcessPlayer } from './ProcessPlayer';
import { TonicizationVisualizer } from './TonicizationVisualizer';
import { WorkTimeline } from './WorkTimeline';
import { Metronome } from '../Rhythm/Metronome';

export const LESSON_COMPONENTS: MDXComponents = {
  // What Markdown makes of a table.
  table: ProseTable,
  AugmentedSixthBuilder,
  CadencePlayer,
  ChordExplorer,
  ChordNamer,
  ConductingPatterns,
  Counterpoint,
  DeeperDive,
  DiatonicChords,
  Example,
  FigureConverter,
  FormPiece,
  FugueAnswer,
  HarmonicFlowchart,
  IntervalExplorer,
  InventionExposition,
  JazzChordExplorer,
  JazzChords,
  JazzVoicings,
  PitchClassSets,
  SetClassTable,
  PolychordBuilder,
  StackBuilder,
  Planing,
  JazzScales,
  ChordScaleExplorer,
  BebopBlocks,
  Keys,
  KeySignatureExplorer,
  MarkedExample,
  SignatureClefs,
  MelodyExample,
  Metronome,
  MixturePalette,
  MotiveTransformer,
  MultiBarRest,
  NeapolitanExplorer,
  NoteExplorer,
  PartWriting,
  PhraseDiagram,
  PivotFinder,
  PopSketch,
  PatternPlayer,
  ContrastExample,
  RhythmExample,
  ScaleBuilder,
  ToneRow,
  ProcessPlayer,
  PhasePlayer,
  TonicizationVisualizer,
  WorkTimeline,
};
