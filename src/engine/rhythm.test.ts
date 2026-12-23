import {
  barTicks,
  bars,
  beamGroups,
  beatsOf,
  durationName,
  durationTicks,
  eventsTicks,
  formatRhythm,
  formatTimeSignature,
  isAcceptedBeamGroup,
  isWellWritten,
  meterName,
  meterOf,
  notationIssues,
  parseRhythm,
  parseTimeSignature,
  rhythmTiming,
  scaleRhythm,
  singleValue,
  soundingNotes,
  tupletGroups,
  valueTicks,
  WHOLE,
} from './rhythm';

const ts = parseTimeSignature;

describe('durations', () => {
  it('counts ticks exactly, with dots and tuplets', () => {
    expect(valueTicks('q')).toBe(WHOLE / 4);
    expect(durationTicks({ value: 'h', dots: 1 })).toBe(valueTicks('h') + valueTicks('q'));
    expect(durationTicks({ value: 'q', dots: 2 })).toBe(
      valueTicks('q') + valueTicks('8') + valueTicks('16'),
    );
    expect(eventsTicks(parseRhythm('3[8 8 8]'))).toBe(valueTicks('q'));
    // Every value down to a 32nd, dotted twice or in a triplet, is a whole number of ticks.
    for (const text of ['32..', '3[32 32 32]', '2[32 32]', '4[32 32 32 32]']) {
      for (const e of parseRhythm(text))
        expect(Number.isInteger(durationTicks(e.duration))).toBe(true);
    }
  });

  it('names values and finds a single value for a sum', () => {
    expect(durationName({ value: 'q', dots: 1 })).toBe('dotted quarter note');
    expect(durationName({ value: 'h', dots: 2 }, true)).toBe('double-dotted half rest');
    expect(durationName(parseRhythm('3[8 8 8]')[0]?.duration ?? { value: 'w', dots: 0 })).toBe(
      'triplet eighth note',
    );
    expect(singleValue(valueTicks('q') * 3)).toEqual({ value: 'h', dots: 1 });
    expect(singleValue(valueTicks('q') * 5)).toBeNull();
  });

  it('counts beats in a meter', () => {
    expect(beatsOf({ value: 'q', dots: 1 }, ts('4/4'))).toBe(1.5);
    expect(beatsOf({ value: 'q', dots: 1 }, ts('6/8'))).toBe(1);
    expect(beatsOf({ value: 'h', dots: 0 }, ts('2/2'))).toBe(1);
  });
});

describe('time signatures and meter', () => {
  it('parses and classifies', () => {
    expect(formatTimeSignature(ts('12/8'))).toBe('12/8');
    expect(() => ts('3/5')).toThrow();
    expect(() => ts('x')).toThrow();
    const m = meterOf(ts('9/8'));
    expect(m && meterName(m)).toBe('compound triple');
    expect(m?.beat).toEqual({ value: 'q', dots: 1 });
    expect(m?.divisionTicks).toBe(valueTicks('8'));
    expect(meterOf(ts('2/2'))?.beat).toEqual({ value: 'h', dots: 0 });
    expect(meterOf(ts('5/4'))).toBeNull();
    expect(barTicks(ts('6/8'))).toBe(valueTicks('h') + valueTicks('q'));
  });
});

describe('rhythm text', () => {
  it('round-trips rests, dots, ties and tuplets', () => {
    for (const text of ['q. 8 3[8 8 8] h~ 8 r8', 'r16 16 8. 2[8 8]', '4[8 8 8 8] rq.']) {
      expect(formatRhythm(parseRhythm(text))).toBe(text);
    }
    expect(parseRhythm('rq')[0]).toEqual({ duration: { value: 'q', dots: 0 }, rest: true });
  });

  it('rejects bad input', () => {
    for (const bad of ['x', 'q...', '3[8 8', '8]', '3[3[8]]']) {
      expect(() => parseRhythm(bad)).toThrow();
    }
  });

  it('scales a rhythm to other note values', () => {
    expect(formatRhythm(scaleRhythm(parseRhythm('q. 8 3[8 8 8] r16'), 1))).toBe('h. q 3[q q q] r8');
    expect(formatRhythm(scaleRhythm(parseRhythm('q 8'), -1))).toBe('8 16');
    expect(() => scaleRhythm(parseRhythm('w'), 1)).toThrow();
  });

  it('splits tuplet groups', () => {
    expect(tupletGroups(parseRhythm('3[8 8 8] 3[8 8 8] q')).map((g) => [g.start, g.end])).toEqual([
      [0, 2],
      [3, 5],
    ]);
  });
});

describe('bars, beams and sounding notes', () => {
  it('puts events in bars and joins ties', () => {
    const r = parseRhythm('h h~ q q h');
    expect(bars(r, ts('4/4'))).toEqual([
      [0, 1],
      [2, 3, 4],
    ]);
    expect(soundingNotes(r).map((n) => n.length)).toEqual([
      valueTicks('h'),
      valueTicks('h') + valueTicks('q'),
      valueTicks('q'),
      valueTicks('h'),
    ]);
    expect(soundingNotes(parseRhythm('q rq q'))).toHaveLength(2);
  });

  it('beams within beats (dotted beats in compound meters)', () => {
    expect(beamGroups(parseRhythm('8 8 8 8 q 16 16 16 16'), ts('4/4'))).toEqual([
      [0, 1],
      [2, 3],
      [5, 6, 7, 8],
    ]);
    expect(beamGroups(parseRhythm('8 8 8 8 8 8'), ts('6/8'))).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
    expect(beamGroups(parseRhythm('8. 16 r8 8 3[8 8 8] q'), ts('4/4'))).toEqual([
      [0, 1],
      [4, 5, 6],
    ]);
  });
});

describe('notation issues (§4.6)', () => {
  it('accepts well-written rhythms, including division-level syncopation', () => {
    expect(isWellWritten(parseRhythm('q q h'), ts('4/4'))).toBe(true);
    expect(isWellWritten(parseRhythm('8 q 8'), ts('2/4'))).toBe(true);
    expect(isWellWritten(parseRhythm('8 q 8 h'), ts('4/4'))).toBe(true);
    expect(isWellWritten(parseRhythm('q. 8 8 8'), ts('6/8'))).toBe(true);
  });

  it('finds tuplet groups that are not whole (M5b)', () => {
    expect(isWellWritten(parseRhythm('3[8 8 8] q h'), ts('4/4'))).toBe(true);
    expect(isWellWritten(parseRhythm('3[q 8] q h'), ts('4/4'))).toBe(true);
    expect(isWellWritten(parseRhythm('2[8 8] q.'), ts('6/8'))).toBe(true);
    const issues = notationIssues(parseRhythm('3[8 8] q q q'), ts('4/4'));
    expect(issues).toContainEqual({ kind: 'incompleteTuplet', start: 0, end: 1 });
  });

  it('finds wrong lengths, notes across bar lines and hidden beats', () => {
    expect(notationIssues(parseRhythm('q q q q q'), ts('4/4'), { bars: 1 })).toEqual([
      { kind: 'tooLong', ticks: 5 * valueTicks('q'), expected: barTicks(ts('4/4')) },
    ]);
    expect(notationIssues(parseRhythm('q q q'), ts('4/4'))[0]?.kind).toBe('tooShort');
    expect(notationIssues(parseRhythm('h. h q'), ts('4/4'))).toContainEqual({
      kind: 'acrossBarline',
      index: 1,
    });
    // 4/4: a quarter on the "and" of 2 hides the middle of the bar.
    expect(notationIssues(parseRhythm('q 8 q 8 q'), ts('4/4'))).toEqual([
      { kind: 'hiddenBeat', index: 2, beat: 3 },
    ]);
    // 6/8: a quarter on the third eighth hides beat 2.
    expect(notationIssues(parseRhythm('q q q'), ts('6/8'))).toEqual([
      { kind: 'hiddenBeat', index: 1, beat: 2 },
    ]);
  });

  it('finds beams that cross a beat', () => {
    const r = parseRhythm('8 8 8 8 h');
    expect(notationIssues(r, ts('4/4'), { beams: [[1, 2]] })).toEqual([
      { kind: 'beamAcrossBeat', group: [1, 2] },
    ]);
    expect(notationIssues(r, ts('4/4'), { beams: beamGroups(r, ts('4/4')) })).toEqual([]);
    // Half-bar beaming in 4/4 is a common convention, not an issue.
    expect(notationIssues(r, ts('4/4'), { beams: [[0, 1, 2, 3]] })).toEqual([]);
  });

  it('accepts beam groupings that some convention uses, and nothing else', () => {
    const eighths = (n: number) => parseRhythm(Array.from({ length: n }, () => '8').join(' '));
    const accepted = (n: number, sig: string, group: number[]) =>
      isAcceptedBeamGroup(eighths(n), group, ts(sig));
    // Inside one beat (the book's rule).
    expect(accepted(8, '4/4', [2, 3])).toBe(true);
    expect(accepted(6, '6/8', [3, 4, 5])).toBe(true);
    // Whole beats: all of 2/4, either half of 4/4, 4+2 or the whole bar in 3/4.
    expect(accepted(4, '2/4', [0, 1, 2, 3])).toBe(true);
    expect(accepted(8, '4/4', [0, 1, 2, 3])).toBe(true);
    expect(accepted(8, '4/4', [4, 5, 6, 7])).toBe(true);
    expect(accepted(6, '3/4', [0, 1, 2, 3])).toBe(true);
    expect(accepted(6, '3/4', [0, 1, 2, 3, 4, 5])).toBe(true);
    // Wrong in every convention: across the middle of 4/4, compound in twos, simple in threes.
    expect(accepted(8, '4/4', [2, 3, 4, 5])).toBe(false);
    expect(accepted(8, '4/4', [0, 1, 2, 3, 4, 5, 6, 7])).toBe(false);
    expect(accepted(6, '6/8', [2, 3])).toBe(false);
    expect(accepted(6, '3/4', [0, 1, 2])).toBe(false);
    expect(accepted(4, '2/4', [1, 2])).toBe(false);
  });
});

describe('rests and bar rests (§4.6)', () => {
  const ts = parseTimeSignature;
  const restIssues = (text: string, sig: string) =>
    notationIssues(parseRhythm(text), ts(sig)).filter((i) => i.kind === 'restHidesBeat');

  it.each([
    ['q rh q', '4/4', 1, 3],
    ['rh. q', '4/4', 0, 2],
    ['8 rq 8', '2/4', 1, 2],
    ['rh.', '6/8', 0, 2],
    ['rh', '3/4', 0, 2],
    ['rq. 8', '2/4', 0, 2],
  ])('flags a rest over a beat: "%s" in %s', (text, sig, index, beat) => {
    expect(restIssues(text, sig)).toEqual([{ kind: 'restHidesBeat', index, beat }]);
    expect(isWellWritten(parseRhythm(text), ts(sig))).toBe(false);
  });

  it.each([
    ['rw', '3/4'],
    ['rw', '6/8'],
    ['rw', '5/4'],
    ['rw', '4/4'],
    ['rh rh', '4/4'],
    ['rh q q', '4/4'],
    ['q q rh', '4/4'],
    ['rq. 8 8 8', '6/8'],
    ['rq q rq', '3/4'],
    ['r8 8 rq', '2/4'],
    ['rw q q q', '3/4'],
  ])('passes "%s" in %s', (text, sig) => {
    const events = parseRhythm(text);
    expect(notationIssues(events, ts(sig))).toEqual([]);
  });

  it('flags a half rest across the middle of 4/4', () => {
    expect(restIssues('q rh q', '4/4')[0]?.beat).toBe(3);
  });

  it('lets a whole rest fill a bar of any meter, but only from the start of a bar', () => {
    expect(eventsTicks(parseRhythm('rw'), ts('3/4'))).toBe(barTicks(ts('3/4')));
    expect(eventsTicks(parseRhythm('rw'), ts('6/4'))).toBe(barTicks(ts('6/4')));
    expect(eventsTicks(parseRhythm('rw'))).toBe(WHOLE); // without a meter: its written value
    expect(bars(parseRhythm('rw q q q'), ts('3/4'))).toEqual([[0], [1, 2, 3]]);
    expect(soundingNotes(parseRhythm('rw q'), ts('3/4'))).toEqual([
      { index: 1, start: barTicks(ts('3/4')), length: valueTicks('q') },
    ]);
    // Mid-bar, a whole rest is just a whole rest, and runs over the bar line.
    const late = notationIssues(parseRhythm('q rw'), ts('4/4'), { bars: 2 });
    expect(late).toContainEqual({ kind: 'acrossBarline', index: 1 });
  });

  it('times a bar rest as a full bar', () => {
    expect(rhythmTiming(parseRhythm('rw q'), ts('3/4'), 60)).toEqual([
      { index: 1, start: 3, length: 1 },
    ]);
  });
});

describe('timing', () => {
  it('times notes by the meter’s beat', () => {
    expect(rhythmTiming(parseRhythm('q q~ 8 r8'), ts('4/4'), 120)).toEqual([
      { index: 0, start: 0, length: 0.5 },
      { index: 1, start: 0.5, length: 0.75 },
    ]);
    // 6/8 at 60: the dotted quarter is one second.
    const starts = rhythmTiming(parseRhythm('q. 8 8 8'), ts('6/8'), 60).map((n) => n.start);
    [0, 1, 4 / 3, 5 / 3].forEach((t, i) => {
      expect(starts[i]).toBeCloseTo(t, 9);
    });
  });
});

describe('pickups, uneven bars and signs', () => {
  it('reads the common-time and cut-time signs, and the groups of an uneven bar', () => {
    expect(parseTimeSignature('C')).toEqual({ beats: 4, unit: 4, symbol: 'C' });
    expect(parseTimeSignature('C|')).toEqual({ beats: 2, unit: 2, symbol: 'C|' });
    expect(parseTimeSignature('7/8:2+2+3')).toEqual({ beats: 7, unit: 8, groups: [2, 2, 3] });
    expect(formatTimeSignature(parseTimeSignature('7/8:2+2+3'))).toBe('7/8');
    for (const bad of ['5/8:3+3', '5/8:5+0', '5/8:', 'c'])
      expect(() => parseTimeSignature(bad), bad).toThrow();
  });

  it('puts a pickup in a bar of its own, and beams by the beats after it', () => {
    const waltz = parseTimeSignature('3/4');
    const quarter = valueTicks('q');
    expect(bars(parseRhythm('q q q q h'), waltz, quarter)).toEqual([[0], [1, 2, 3], [4]]);
    // Two eighths before beat 1 of 6/8 are the end of its second beat.
    const events = parseRhythm('8 8 8 8 8 8');
    expect(beamGroups(events, parseTimeSignature('6/8'), quarter)).toEqual([
      [0, 1],
      [2, 3, 4],
    ]);
    expect(() => bars(events, waltz, 3 * quarter)).toThrow('A pickup is shorter than a bar');
  });

  it('beams an uneven bar by its groups', () => {
    const events = parseRhythm('8 8 8 8 8 q. q');
    expect(beamGroups(events, parseTimeSignature('5/8:3+2'))).toEqual([
      [0, 1, 2],
      [3, 4],
    ]);
    expect(beamGroups(events, parseTimeSignature('5/8:2+3'))).toEqual([
      [0, 1],
      [2, 3, 4],
    ]);
    // In 5/4 the quarter is the beat, whatever the groups.
    expect(beamGroups(parseRhythm('8 8 8 8 h.'), parseTimeSignature('5/4:3+2'))).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('keeps triplets of a quarter and an eighth apart', () => {
    const text = '3[q 8] 3[q 8] 3[8 q] 3[8 r8 8]';
    expect(tupletGroups(parseRhythm(text)).map((g) => [g.start, g.end])).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 8],
    ]);
    expect(formatRhythm(parseRhythm(text))).toBe(text);
  });

  const groupsOf = (text: string) => tupletGroups(parseRhythm(text)).map((g) => [g.start, g.end]);

  it.each([
    ['3[q q 8 8]', [[0, 3]]],
    ['3[8 8 q q]', [[0, 3]]],
    ['3[8. 16 8]', [[0, 2]]],
    ['3[q. 8 q]', [[0, 2]]],
    ['2[q 8 8]', [[0, 2]]],
    ['4[8 16 16 8 8]', [[0, 4]]],
    [
      '3[q q 8 8] 3[q 8]',
      [
        [0, 3],
        [4, 5],
      ],
    ],
    [
      '3[q 8] 3[q 8]',
      [
        [0, 1],
        [2, 3],
      ],
    ],
    [
      '3[q 8] 3[8 q]',
      [
        [0, 1],
        [2, 3],
      ],
    ],
  ])('reads %s as whole groups', (text, groups) => {
    expect(groupsOf(text)).toEqual(groups);
    expect(formatRhythm(parseRhythm(text))).toBe(text);
    const kinds = notationIssues(parseRhythm(text), ts('4/4')).map((i) => i.kind);
    expect(kinds).not.toContain('incompleteTuplet');
  });

  it('reads a run that could be one group or two as two', () => {
    // The same events as 3[q 8] 3[8 q].
    expect(groupsOf('3[q 8 8 q]')).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('keeps the whole groups at the start of an unfinished run', () => {
    expect(groupsOf('3[8 8 8] 3[8 8]')).toEqual([
      [0, 2],
      [3, 4],
    ]);
    expect(groupsOf('3[q q 8]')).toEqual([[0, 2]]);
    const issues = notationIssues(parseRhythm('3[8 8 8] 3[8 8]'), ts('4/4'));
    expect(issues.filter((i) => i.kind === 'incompleteTuplet')).toEqual([
      { kind: 'incompleteTuplet', start: 3, end: 4 },
    ]);
  });
});
