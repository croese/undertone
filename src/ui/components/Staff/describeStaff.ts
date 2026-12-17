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
const VOICE_ORDER = ['soprano', 'alto', 'tenor', 'bass', undefined];
const MARK_WORDS: Record<NoteMark, string> = {
  selected: 'selected',
  correct: 'correct',
  wrong: 'wrong',
  expected: 'expected',
  warning: 'warning',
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
      // Four-part writing names each voice, soprano first.
      (c.notes.some((n) => n.voice)
        ? [...c.notes].sort((a, b) => VOICE_ORDER.indexOf(a.voice) - VOICE_ORDER.indexOf(b.voice))
        : c.notes
      )
        .map((n) => {
          const note = (p: typeof n.pitch, mark: NoteMark | undefined) =>
            formatPitch(p) + (mark ? ` (${MARK_WORDS[mark]})` : '');
          const main = note(n.pitch, n.mark);
          // A non-chord tone (M7b): the voice's two eighths, in order.
          const both = n.nct
            ? n.nct.onBeat
              ? `${note(n.nct.pitch, n.nct.mark)} then ${main}`
              : `${main} then ${note(n.nct.pitch, n.nct.mark)}`
            : main;
          return (n.voice ? `${n.voice} ` : '') + both;
        })
        .join(c.notes.some((n) => n.voice) ? ', ' : ' '),
    )
    .join('; then ');
  return `${head}: ${body}`;
}
