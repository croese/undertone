/**
 * Every generator, by id. Drill JSON names one of these in its "generator" field.
 * Add a new question type here after writing it in `generators/`.
 */
import type { Generator } from './framework/types';
import { intervalGenerator } from './generators/interval';
import { keySignatureGenerator } from './generators/keySignature';
import { noteGenerator } from './generators/note';
import { scaleGenerator } from './generators/scale';
import { sightReadingGenerator } from './generators/sightReading';

export const GENERATORS: ReadonlyMap<string, Generator> = new Map<string, Generator>(
  [
    noteGenerator,
    keySignatureGenerator,
    scaleGenerator,
    intervalGenerator,
    sightReadingGenerator,
  ].map((g) => [g.id, g as Generator]),
);
