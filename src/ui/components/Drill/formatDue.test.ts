import { formatDue } from './formatDue';
import { itemStatus } from './itemStatus';
import { DAY, T0, item } from '../../../test/srsFixtures';

describe('formatDue', () => {
  it('reads naturally', () => {
    expect(formatDue(T0, T0)).toBe('now');
    expect(formatDue(T0 + 20 * 60_000, T0)).toBe('in 20 minutes');
    expect(formatDue(T0 + 3_600_000, T0)).toBe('in 1 hour');
    expect(formatDue(T0 + 5 * 3_600_000, T0)).toBe('in 5 hours');
    expect(formatDue(T0 + DAY, T0)).toMatch(/^tomorrow \(/);
    expect(formatDue(T0 + 4 * DAY, T0)).toMatch(/^in 4 days \(/);
  });

  it('describes an item', () => {
    expect(itemStatus(undefined, true, T0)).toBe('new');
    expect(itemStatus(undefined, false, T0)).toBe('locked');
    expect(itemStatus(item('d', 0, 'read', T0), true, T0)).toBe('due now');
    expect(itemStatus(item('d', 0, 'read', T0 + 2 * DAY), true, T0)).toMatch(
      /^next review in 2 days/,
    );
  });
});
