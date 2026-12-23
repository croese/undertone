/** Text description of a staff for screen readers (the SVG itself is hidden from assistive tech). */
import { formatKey, signatureCount } from '../../../engine/key';
import { formatPitch } from '../../../engine/pitch';
import { describeMarkings, parseMarkings } from '../../../engine/markings';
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
  const markings = model.rhythm?.markings;
  return `${head}: ${body}${markings ? `. Markings: ${describeMarkings(parseMarkings(markings))}` : ''}`;
}

const LINE_VALUES = {
  w: 'whole',
  h: 'half',
  q: 'quarter',
  '8': 'eighth',
  '16': 'sixteenth',
} as const;

/** Parts on their own staves (M7c): each part's name, then its notes, bar by bar. */
function describeLines(model: Pick<StaffModel, 'keySignature' | 'lines'>): string {
  // The signature, not a key: a modal part (D dorian) has C major's.
  const count = model.keySignature ? signatureCount(model.keySignature) : 0;
  const head =
    count === 0
      ? ''
      : `${String(Math.abs(count))} ${count > 0 ? 'sharp' : 'flat'}${Math.abs(count) === 1 ? '' : 's'} in the key signature. `;
  const parts = (model.lines ?? []).map((line) => {
    const notes: string[] = [];
    let blanks = 0;
    const flush = () => {
      if (blanks > 0) notes.push(blanks === 1 ? 'a blank' : `${String(blanks)} blanks`);
      blanks = 0;
    };
    for (const n of line.notes) {
      if (!n.pitch && !n.rest && !n.cursor) {
        blanks++;
        continue;
      }
      flush();
      const value = `${n.dots ? 'dotted ' : ''}${LINE_VALUES[n.duration]}`;
      const what = n.rest
        ? `${value} rest`
        : n.pitch
          ? `${n.also?.length ? `chord ${[n.pitch, ...n.also].map(formatPitch).join(' ')}` : formatPitch(n.pitch)}${n.duration === 'w' && !n.dots ? '' : ` ${value}`}`
          : 'the next note goes here';
      const mark = n.mark && !n.cursor ? ` (${MARK_WORDS[n.mark]})` : '';
      const labels = [n.above, n.below].filter(Boolean).join(', ');
      notes.push(`${what}${n.tie ? ' tied to' : ''}${mark}${labels ? ` [${labels}]` : ''}`);
    }
    flush();
    const written = line.notes.some((n) => n.pitch || n.rest);
    return `${line.name} (${CLEF_NAMES[line.clef].toLowerCase()} clef): ${written ? notes.join(', ') : 'empty'}`;
  });
  return `${head}${parts.join('. ')}`;
}

export function describeStaff(
  model: Pick<StaffModel, 'clef' | 'keySignature' | 'columns' | 'rhythm' | 'lines'>,
): string {
  if (model.lines) return describeLines(model);
  if (model.rhythm?.restBars)
    return `${CLEF_NAMES[model.clef]} staff: a rest of ${String(model.rhythm.restBars)} bars`;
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
