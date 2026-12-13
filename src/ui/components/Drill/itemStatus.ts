/** Short status text for one SRS item (drill × tier × mode), for drill lists and pickers. */
import type { SrsItem } from '../../../srs/items';
import { formatDue } from './formatDue';

export function itemStatus(item: SrsItem | undefined, open: boolean, now: number): string {
  if (!item) return open ? 'new' : 'locked';
  if (item.card.due <= now) return 'due now';
  return `next review ${formatDue(item.card.due, now)}`;
}
