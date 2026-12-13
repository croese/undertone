/**
 * Every generator, by id. Drill JSON names one of these in its "generator" field.
 * Add a new question type here after writing it in `generators/`.
 */
import type { Generator } from './framework/types';
import { intervalGenerator } from './generators/interval';

export const GENERATORS: ReadonlyMap<string, Generator> = new Map<string, Generator>(
  [intervalGenerator as Generator].map((g) => [g.id, g]),
);
