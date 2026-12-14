// M5b generators: tapping rhythms (rhythmTap) and writing them (rhythmWrite: finish, rewrite, dictation).
import {
  barTicks,
  eventsTicks,
  formatRhythm,
  isWellWritten,
  notationIssues,
  parseRhythm,
  type RhythmEvent,
} from '../../engine/rhythm';
import { tapWindow } from '../../engine/tapTiming';
import { drillById } from '../drills';
import { createRng } from '../framework/rng';
import type { Answer, Question } from '../framework/types';
import { signature } from './rhythmShared';
import { type RhythmTapData, rhythmTapGenerator } from './rhythmTap';
import { type RhythmWriteData, rhythmWriteGenerator } from './rhythmWrite';

const tapParams = (extra: object = {}) =>
  rhythmTapGenerator.parse({ signatures: ['4/4'], bpm: 60, ...extra });
const writeParams = (extra: object = {}) =>
  rhythmWriteGenerator.parse({ signatures: ['2/4', '3/4', '4/4'], ...extra });

/** A tap question with a known rhythm (60 bpm: one beat a second). */
function tapQuestion(rhythm: string, mode: 'play' | 'hear' = 'play'): Question<RhythmTapData> {
  const q = rhythmTapGenerator.generate(createRng(1), tapParams(), mode);
  return { ...q, data: { ...q.data, signature: '4/4', rhythm: parseRhythm(rhythm) } };
}

const taps = (times: number[]): Answer => ({ kind: 'taps', times });
const written = (text: string): Answer => ({ kind: 'rhythm', events: parseRhythm(text) });

describe('rhythmTap', () => {
  it('shows the rhythm to tap in play mode and plays it in hear mode', () => {
    const play = rhythmTapGenerator.generate(createRng(3), tapParams(), 'play');
    expect(play.prompt.staff?.rhythm?.rhythmOnly).toBe(true);
    expect(play.prompt.timed).toBeUndefined();
    const hear = rhythmTapGenerator.generate(createRng(3), tapParams(), 'hear');
    expect(hear.prompt.staff).toBeUndefined();
    expect(hear.prompt.timed?.notes.length).toBeGreaterThan(0);
  });

  it('asks for taps after a count-in bar, with clicks on the beats unless turned off', () => {
    const q = rhythmTapGenerator.generate(createRng(3), tapParams(), 'play');
    if (q.input.kind !== 'taps') throw new Error('taps expected');
    expect(q.input.countIn).toBe(4);
    expect(q.input.beatSeconds).toBe(1);
    expect(q.input.clicks.length).toBeGreaterThan(4);
    expect(q.input.length).toBeGreaterThan(4);
    const quiet = rhythmTapGenerator.generate(createRng(3), tapParams({ clicks: false }), 'play');
    if (quiet.input.kind !== 'taps') throw new Error('taps expected');
    expect(quiet.input.clicks).toHaveLength(4);
  });

  it('accepts a steady tapper 0.9 of a window late or early, in every tap drill tier', () => {
    for (const id of ['rhythm.tap-reading', 'rhythm.tap-back']) {
      const drill = drillById(id);
      if (!drill) throw new Error(`no drill ${id}`);
      for (const tier of drill.tiers) {
        for (let seed = 0; seed < 60; seed++) {
          const mode = drill.modes[0] as 'play' | 'hear';
          const q = rhythmTapGenerator.generate(createRng(seed), tier.params as never, mode);
          const solution = rhythmTapGenerator.solve(q);
          if (solution.kind !== 'taps' || q.input.kind !== 'taps') throw new Error('taps expected');
          for (const shift of [0.9, -0.9]) {
            const w = tapWindow(q.input.beatSeconds);
            const times = solution.times.map((t) => t + shift * w);
            const result = rhythmTapGenerator.check(q, taps(times));
            expect(result.correct, `${id} "${tier.label}" ${formatRhythm(q.data.rhythm)}`).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it('accepts its own solution in every mode and drill setting', () => {
    for (let seed = 0; seed < 30; seed++) {
      for (const mode of ['play', 'hear'] as const) {
        const params = tapParams({ signatures: ['3/4', '6/8'], level: 3, bars: 2 });
        const q = rhythmTapGenerator.generate(createRng(seed), params, mode);
        expect(rhythmTapGenerator.check(q, rhythmTapGenerator.solve(q)).correct).toBe(true);
      }
    }
  });

  it('accepts taps within an eighth of a beat, and says the average lean', () => {
    const q = tapQuestion('q q h');
    const r = rhythmTapGenerator.check(q, taps([0.05, 1.1, 2.08]));
    expect(r.correct).toBe(true);
    expect(r.feedback.message).toMatch(/^In time: every note within 125 ms/);
    expect(r.feedback.message).toContain('77 ms late');
    expect(r.feedback.taps?.notes.map((n) => n.tap)).toEqual([0.05, 1.1, 2.08]);
    expect(r.feedback.taps?.seconds).toBe(4);
  });

  it('says which notes were late, early or missed, and logs the main problem', () => {
    const q = tapQuestion('q q 8 8 q');
    const late = rhythmTapGenerator.check(q, taps([0, 1.3, 2, 2.5, 3]));
    expect(late.correct).toBe(false);
    expect(late.feedback.message).toMatch(/^4 of 5 notes in time\. Beat 2: 300 ms late/);
    expect(late.feedback.message).toContain('calibrate tap timing in Settings');
    expect(late.confusion).toEqual({ topic: 'tapping', expected: 'in time', given: 'late' });
    const missed = rhythmTapGenerator.check(q, taps([0, 1, 2, 3]));
    expect(missed.feedback.message).toContain('After beat 3: no tap');
    expect(missed.confusion?.given).toBe('missed');
    const extra = rhythmTapGenerator.check(q, taps([0, 1, 1.5, 2, 2.5, 3]));
    expect(extra.feedback.message).toContain('An extra tap after beat 2');
    expect(extra.feedback.taps?.extra).toEqual([1.5]);
  });

  it('explains a question with no taps', () => {
    const r = rhythmTapGenerator.check(tapQuestion('h h'), taps([]));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain('No taps arrived');
  });

  it('names the bar in longer rhythms', () => {
    const r = rhythmTapGenerator.check(tapQuestion('w q q h'), taps([0, 4, 5]));
    expect(r.feedback.message).toContain('Bar 2, beat 3: no tap');
  });
});

function writeQuestion(
  mode: 'write' | 'hear',
  tasks: ('complete' | 'rewrite')[],
  seed: number,
  extra: object = {},
): Question<RhythmWriteData> {
  return rhythmWriteGenerator.generate(createRng(seed), writeParams({ tasks, ...extra }), mode);
}

describe('rhythmWrite: finish the bar', () => {
  it('gives the start of a well-written bar, with one to three beats missing', () => {
    for (let seed = 0; seed < 40; seed++) {
      const level = ((seed % 3) + 1) as 1 | 2 | 3;
      const q = writeQuestion('write', ['complete'], seed, { level });
      const ts = signature(q.data.signature);
      expect(q.input).toMatchObject({ kind: 'rhythm', bars: 1, given: q.data.given });
      expect(isWellWritten(q.data.answer, ts)).toBe(true);
      const missing = (barTicks(ts) - eventsTicks(q.data.given)) / (barTicks(ts) / ts.beats);
      expect(missing).toBeGreaterThanOrEqual(1);
      expect(missing).toBeLessThanOrEqual(level);
      expect(rhythmWriteGenerator.check(q, rhythmWriteGenerator.solve(q)).correct).toBe(true);
    }
  });

  function completeQuestion(given: string, sig = '4/4'): Question<RhythmWriteData> {
    const q = writeQuestion('write', ['complete'], 1);
    const answer = parseRhythm(`${given} q`);
    return {
      ...q,
      data: { ...q.data, signature: sig, given: parseRhythm(given), answer },
    };
  }

  it('accepts any well-written ending', () => {
    const q = completeQuestion('q q q');
    expect(rhythmWriteGenerator.check(q, written('q q q 8 8')).correct).toBe(true);
    const rest = rhythmWriteGenerator.check(q, written('q q q rq'));
    expect(rest.correct).toBe(true);
    expect(rest.feedback.message).toContain('Another ending: quarter note');
  });

  it('says when the bar doesn’t add up, or the given notes changed', () => {
    const q = completeQuestion('q q q');
    const short = rhythmWriteGenerator.check(q, written('q q q 8'));
    expect(short.correct).toBe(false);
    expect(short.feedback.message).toMatch(
      /^Your rhythm adds up to 3½ beats, but a bar of 4\/4 holds 4 beats\./,
    );
    expect(short.feedback.message).toContain('One way to finish it: quarter note.');
    expect(short.confusion).toEqual({
      topic: 'rhythmWriting',
      expected: 'written clearly',
      given: 'too short',
    });
    const changed = rhythmWriteGenerator.check(q, written('h q q'));
    expect(changed.feedback.message).toMatch(/^Keep the notes you were given/);
  });

  it('marks a note that hides the middle of the bar', () => {
    const q = completeQuestion('q 8');
    const r = rhythmWriteGenerator.check(q, written('q 8 q 8 q'));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain(
      'The note after beat 2 hides beat 3 (the middle of the bar should be visible): split it at the beat and tie the halves.',
    );
    expect(r.feedback.given?.columns[2]?.mark).toBe('wrong');
  });

  it('marks an unfinished triplet', () => {
    const q = completeQuestion('q q q');
    const r = rhythmWriteGenerator.check(q, written('q q q 3[8 8] 8'));
    expect(r.feedback.message).toContain('The triplet on beat 4 isn’t complete');
  });
});

describe('rhythmWrite: rewrite clearly', () => {
  it('shows an unclear rhythm whose clear version is the answer', () => {
    const kinds = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const q = writeQuestion('write', ['rewrite'], seed, {
        signatures: ['3/4', '4/4', '6/8'],
        level: 2,
      });
      const ts = signature(q.data.signature);
      const shown = q.data.shown as RhythmEvent[];
      const issues = notationIssues(shown, ts, { bars: q.data.bars });
      expect(issues.length).toBeGreaterThan(0);
      for (const i of issues) kinds.add(i.kind);
      expect(notationIssues(q.data.answer, ts, { bars: q.data.bars })).toEqual([]);
      expect(q.prompt.staff?.columns).toHaveLength(shown.length);
      expect(rhythmWriteGenerator.check(q, rhythmWriteGenerator.solve(q)).correct).toBe(true);
      // Copying the unclear version isn't right.
      expect(rhythmWriteGenerator.check(q, { kind: 'rhythm', events: shown }).correct).toBe(false);
    }
    expect([...kinds].sort()).toEqual(['acrossBarline', 'hiddenBeat']);
  });

  it('needs the same sound, lengths included', () => {
    const q = writeQuestion('write', ['rewrite'], 2);
    const d: RhythmWriteData = {
      ...q.data,
      signature: '4/4',
      bars: 1,
      shown: parseRhythm('q 8 q 8 q'),
      answer: parseRhythm('q 8 8~ 8 8 q'),
    };
    const qq = { ...q, data: d };
    expect(rhythmWriteGenerator.check(qq, written('q 8 8~ 8 8 q')).correct).toBe(true);
    const shorter = rhythmWriteGenerator.check(qq, written('q 8 8 r8 8 q'));
    expect(shorter.correct).toBe(false);
    expect(shorter.feedback.message).toContain('held for a different length');
    const other = rhythmWriteGenerator.check(qq, written('q q q q'));
    expect(other.feedback.message).toContain('should sound the same as the one shown');
  });
});

describe('rhythmWrite: dictation', () => {
  it('plays the rhythm and accepts its own solution', () => {
    for (let seed = 0; seed < 20; seed++) {
      const q = writeQuestion('hear', ['complete'], seed, { level: 3, bars: 2 });
      expect(q.data.task).toBe('dictation');
      expect(q.prompt.timed?.notes.length).toBeGreaterThan(0);
      expect(q.prompt.staff).toBeUndefined();
      expect(q.input).toMatchObject({ kind: 'rhythm', bars: 2, given: [] });
      expect(rhythmWriteGenerator.check(q, rhythmWriteGenerator.solve(q)).correct).toBe(true);
    }
  });

  function dictation(rhythm: string): Question<RhythmWriteData> {
    const q = writeQuestion('hear', ['complete'], 1);
    return { ...q, data: { ...q.data, signature: '4/4', bars: 1, answer: parseRhythm(rhythm) } };
  }

  it('grades on where notes start: a shorter note and a rest is mentioned, not wrong', () => {
    const r = rhythmWriteGenerator.check(dictation('q q h'), written('q 8 r8 h'));
    expect(r.correct).toBe(true);
    expect(r.feedback.message).toContain('holds some of them differently');
  });

  it('logs the beat that was heard wrong', () => {
    const r = rhythmWriteGenerator.check(dictation('q 8. 16 h'), written('q 8 16 16 h'));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain('the notes first differ after beat 2');
    expect(r.confusion).toEqual({ topic: 'rhythmDictation', expected: '8. 16', given: '8 16 16' });
    expect(formatRhythm(parseRhythm('8. 16'))).toBe('8. 16');
  });

  it('still checks how it is written', () => {
    const r = rhythmWriteGenerator.check(dictation('q 8 8~ 8 8 q'), written('q 8 q 8 q'));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toContain('hides beat 3');
  });
});
