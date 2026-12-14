import { parseRhythm, parseTimeSignature } from '../../../engine/rhythm';
import { rhythmStatus } from './rhythmStatus';

describe('rhythmStatus', () => {
  const ts = parseTimeSignature('3/4');
  it('counts beats written against the bars', () => {
    expect(rhythmStatus(parseRhythm('q 8'), ts)).toEqual({
      text: '1½ of 3 beats written.',
      state: 'short',
    });
    expect(rhythmStatus(parseRhythm('h q'), ts).state).toBe('full');
    expect(rhythmStatus(parseRhythm('h h'), ts)).toEqual({
      text: '4 of 3 beats: 1 beat too many.',
      state: 'over',
    });
    expect(rhythmStatus(parseRhythm('h. q'), ts, 2).text).toBe('4 of 6 beats (2 bars) written.');
  });

  it('counts compound beats', () => {
    expect(rhythmStatus(parseRhythm('q. 8 8 8'), parseTimeSignature('6/8')).text).toBe(
      '2 of 2 beats: full.',
    );
  });
});
