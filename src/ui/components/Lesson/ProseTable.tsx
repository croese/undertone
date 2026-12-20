/**
 * A Markdown table in a lesson, in a box that scrolls sideways when the table is wider than the page, as on a phone.
 * A box around it, and not `display: block` on the table, which can stop screen readers treating it as a table.
 */
import type { ComponentProps } from 'react';
import styles from './Lesson.module.css';

export function ProseTable(props: ComponentProps<'table'>) {
  return (
    <div className={styles.tableWrap}>
      <table {...props} />
    </div>
  );
}
