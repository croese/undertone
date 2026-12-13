/** Display names for the four drill modes. */
import type { Mode } from '../../../exercises/framework/types';

export const MODE_INFO: Record<Mode, { name: string; hint: string }> = {
  read: { name: 'Read', hint: 'name what’s on the staff' },
  write: { name: 'Write', hint: 'put it on the staff' },
  hear: { name: 'Hear', hint: 'name what you hear' },
  play: { name: 'Play', hint: 'play it on a keyboard' },
};
