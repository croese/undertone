import { describeEvent } from './describeEvent';

describe('describeEvent', () => {
  it('describes each event type', () => {
    expect(describeEvent({ type: 'noteOff', midi: 61, time: 0, source: 'midi' })).toMatch(
      /Note off C♯4 \(61\)/,
    );
    expect(describeEvent({ type: 'sustain', down: true, time: 0, source: 'midi' })).toBe(
      'Sustain down',
    );
    expect(describeEvent({ type: 'sustain', down: false, time: 0, source: 'midi' })).toBe(
      'Sustain up',
    );
    expect(
      describeEvent({ type: 'sequence', notes: [{ midi: 60, time: 0 }], source: 'qwerty' }),
    ).toMatch(/Sequence C4/);
  });
});
