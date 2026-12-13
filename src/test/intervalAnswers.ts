/** The right answer to an interval question, for tests that need to answer correctly. */
import { intervalName } from '../engine/interval';
import { pitchToMidi } from '../engine/pitch';
import type { IntervalData } from '../exercises/generators/interval';
import type { Answer, Question } from '../exercises/framework/types';

export function correctIntervalAnswer(q: Question): Answer {
  const d = q.data as IntervalData;
  switch (q.input.kind) {
    case 'choice':
      return { kind: 'choice', id: intervalName(d.interval) };
    case 'staff':
      return { kind: 'staff', columns: [[d.start], [d.end]] };
    case 'notes':
      return { kind: 'notes', midis: [pitchToMidi(d.start), pitchToMidi(d.end)] };
  }
}
