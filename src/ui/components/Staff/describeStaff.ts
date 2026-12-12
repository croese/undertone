/** Text description of a staff for screen readers (the SVG itself is hidden from assistive tech). */
import { formatKey } from '../../../engine/key';
import { formatPitch } from '../../../engine/pitch';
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

export function describeStaff(
  model: Pick<StaffModel, 'clef' | 'keySignature' | 'columns'>,
): string {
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
