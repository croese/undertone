import { weakSpotKey } from '../../../srs/weakSpots';
import { blockTitle } from '../Practice/blockTitle';
import { directionsText, pairLabel } from './weakSpotText';

const CASES: [
  topic: string,
  expected: string,
  given: string,
  expectedWords: string,
  givenWords: string,
][] = [
  ['noteValue-beats', '32 in 3/8', '0.5', '32nd note in 3/8', '½ of a beat'],
  ['noteValue-beats', 'h. in 6/8', '3', 'dotted half note in 6/8', '3 beats'],
  ['noteValue-beats', 'q in 4/4', '1.5', 'quarter note in 4/4', '1½ beats'],
  ['noteValue-sum', 'q~ q', 'q', 'quarter tied to quarter', 'quarter note'],
  ['noteValue-sum', 'h~ q~ 8', 'h.', 'half tied to quarter tied to eighth', 'dotted half note'],
  ['noteValue-tuplet', '3[16 16 16]', '16', '16th-note triplet', '16th note'],
  ['noteValue-tuplet', '2[q q]', 'h', 'quarter-note duplet', 'half note'],
  ['noteValue-name', 'half rest', 'whole rest', 'half rest', 'whole rest'],
  ['interval', 'M6', 'm6', 'M6', 'm6'],
  // Not something the drill logs: shown as it is.
  ['noteValue-sum', 'x~ y', 'q', 'x~ y', 'quarter note'],
];

describe('weak spots in words', () => {
  it.each(CASES)('%s: %s answered as %s', (topic, expected, given, a, b) => {
    expect(pairLabel({ topic, pair: [expected, given] })).toBe(`${a} / ${b}`);
    const directions = [
      { expected, given, count: 2 },
      { expected: given, given: expected, count: 1 },
    ];
    expect(directionsText({ topic, directions })).toBe(`${a} answered as ${b} ×2, ${b} as ${a}`);
  });

  it('uses the same words in a practice block', () => {
    const focus = weakSpotKey('noteValue-tuplet', '3[16 16 16]', '16');
    expect(blockTitle({ drillId: 'rhythm.values', tier: 0, mode: 'read', focus })).toBe(
      'Weak spot 16th note / 16th-note triplet: Note and rest values · Read · level 1',
    );
  });
});
