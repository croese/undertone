/** Text description of a staff for screen readers (the SVG itself is hidden from assistive tech). */
import { formatKey } from '../../../engine/key';
import { formatPitch } from '../../../engine/pitch';
import { durationName, formatTimeSignature } from '../../../engine/rhythm';
import type { NoteMark, StaffModel } from './types';

const CLEF_NAMES = {
  treble: 'Treble',
  bass: 'Bass',
  alto: 'Alto',
  tenor: 'Tenor',
  grand: 'Grand',
} as const;
const MARK_WORDS: Record<NoteMark, string> = {
  selected: 'selected',
  correct: 'correct',
  wrong: 'wrong',
  expected: 'expected',
};

function describeRhythm(model: Pick<StaffModel, 'clef' | 'columns' | 'rhythm'>): string {
  const ts = model.rhythm?.timeSignature;
  const head = `${model.rhythm?.rhythmOnly ? 'Rhythm' : `${CLEF_NAMES[model.clef]} staff`}${ts && !model.rhythm?.hideTimeSignature ? ` in ${formatTimeSignature(ts)}` : ''}`;
  // A column without a duration is StaffEntry's free slot: nothing written there yet.
  const columns = model.columns.filter((c) => c.duration);
  if (columns.length === 0) return `${head}, empty`;
  const body = columns
    .map((c) => {
      const pitches =
        c.rest || model.rhythm?.rhythmOnly
          ? ''
          : ` ${c.notes.map((n) => formatPitch(n.pitch)).join(' ')}`;
      const name = c.duration ? durationName(c.duration, c.rest) : '';
      const marks = c.mark ?? c.notes.find((n) => n.mark)?.mark;
      return `${name}${pitches}${c.tie ? ' tied to' : ''}${marks ? ` (${MARK_WORDS[marks]})` : ''}`;
    })
    .join(', ');
  return `${head}: ${body}`;
}

export function describeStaff(
  model: Pick<StaffModel, 'clef' | 'keySignature' | 'columns' | 'rhythm'>,
): string {
  if (model.rhythm?.rhythmOnly || model.columns.some((c) => c.duration)) {
    return describeRhythm(model);
  }
  const head = `${CLEF_NAMES[model.clef]} staff${model.keySignature ? `, ${formatKey(model.keySignature)}` : ''}`;
  const columns = model.columns.filter((c) => c.notes.length > 0);
  if (columns.length === 0) return `${head}, empty`;
  const body = columns
    .map((c) =>
      c.notes
        .map((n) => formatPitch(n.pitch) + (n.mark ? ` (${MARK_WORDS[n.mark]})` : ''))
        .join(' '),
    )
    .join('; then ');
  return `${head}: ${body}`;
}
