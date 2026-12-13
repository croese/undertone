import type { Answer } from '../../../exercises/framework/types';

/** The whole octaves (C to C) around a played answer's notes; null for other answers. */
export function playRange(answer: Answer): [number, number] | null {
  const notes =
    answer.kind === 'notes' ? answer.midis : answer.kind === 'steps' ? answer.steps.flat() : [];
  if (notes.length === 0) return null;
  const low = Math.min(...notes);
  const high = Math.max(...notes);
  return [low - (low % 12), high + ((12 - (high % 12)) % 12)];
}
