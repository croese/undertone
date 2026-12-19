/**
 * Lesson widget, ch. 34 (M9d): the tone-row tool with the parts a lesson has reached.
 * <ToneRow row="0 3 1 8 7 10 2 11 9 4 6 5" show="forms|matrix" form="I5" />
 */
import { readRow, ROW_KINDS, type RowKind } from '../../../engine/toneRow';
import { ROW_PARTS, type RowPart } from '../ToneRow/rowParts';
import { ToneRowTool } from '../ToneRow/ToneRowTool';
import styles from './Lesson.module.css';

export function ToneRow({
  row,
  show = 'forms',
  form,
  title = 'Try it: a row and its forms',
}: {
  /** Twelve numbers or note names. */
  row: string;
  /** The parts to show, "|"-separated. */
  show?: string;
  /** The form to start with: "RI10". */
  form?: string;
  title?: string;
}) {
  const read = readRow(row);
  const parts = show.split('|');
  const [, kind = '', n = ''] = /^(RI|[PIR])(\d+)$/.exec(form ?? 'P0') ?? [];
  if (
    !('row' in read) ||
    !parts.every((p) => ROW_PARTS.includes(p as RowPart)) ||
    !ROW_KINDS.includes(kind as RowKind)
  )
    throw new Error(`ToneRow: ${row} ${show} ${form ?? ''}`);
  return (
    <section className={styles.widget} aria-label="Tone row">
      <h3>{title}</h3>
      <ToneRowTool
        start={read.row}
        show={parts as RowPart[]}
        {...(form ? { form: { kind: kind as RowKind, n: Number(n) } } : {})}
      />
    </section>
  );
}
