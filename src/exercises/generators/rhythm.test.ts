// The chapter 4 generators: meter, note values, notation errors and rhythm by ear.
import {
  barTicks,
  beamGroups,
  beatsOf,
  durationTicks,
  eventsTicks,
  formatRhythm,
  isAcceptedBeamGroup,
  isWellWritten,
  meterName,
  meterOf,
  notationIssues,
  parseRhythm,
  type RhythmEvent,
} from '../../engine/rhythm';
import { createRng } from '../framework/rng';
import type { Answer, Notation, Question } from '../framework/types';
import { type MeterData, meterGenerator } from './meter';
import { beatWord, formatBeats, type NoteValueData, noteValueGenerator } from './noteValue';
import { classify, type RhythmErrorsData, rhythmErrorsGenerator } from './rhythmErrors';
import { type RhythmHearingData, rhythmHearingGenerator } from './rhythmHearing';
import {
  cellEvents,
  DRILL_SIGNATURES,
  describeEvents,
  randomBars,
  rhythmSound,
  signature,
  soundKey,
} from './rhythmShared';
import { withArticle } from './shared';

const choice = (id: string): Answer => ({ kind: 'choice', id });

function eventsOf(n: Notation): RhythmEvent[] {
  return n.columns.map((c) => ({
    duration: c.duration ?? { value: 'q', dots: 0 },
    ...(c.rest ? { rest: true } : {}),
    ...(c.tie ? { tie: true } : {}),
  }));
}

function wrongIds(q: Question, right: Answer): string[] {
  if (q.input.kind !== 'choice' || right.kind !== 'choice') return [];
  return q.input.options.map((o) => o.id).filter((id) => id !== right.id);
}

describe('rhythm helpers', () => {
  it('writes cells in each time signature’s note values', () => {
    expect(formatRhythm(cellEvents('q. 8', signature('2/2')))).toBe('h. q');
    expect(formatRhythm(cellEvents('8 8 8', signature('6/4')))).toBe('q q q');
    expect(formatRhythm(cellEvents('8 8', signature('3/8')))).toBe('16 16');
  });

  it('makes well-written bars in every drill time signature and level', () => {
    for (const text of DRILL_SIGNATURES) {
      const ts = signature(text);
      for (const level of [1, 2, 3] as const) {
        const rng = createRng(level);
        for (let i = 0; i < 20; i++) {
          const bars = randomBars(rng, ts, level, 2);
          expect(eventsTicks(bars), text).toBe(2 * barTicks(ts));
          expect(isWellWritten(bars, ts), `${text} ${formatRhythm(bars)}`).toBe(true);
          expect(bars[0]?.rest).toBeFalsy();
        }
      }
    }
  });

  it('plays a rhythm after a count-in, or with a low note on each downbeat', () => {
    const rhythm = parseRhythm('q 8 8 h');
    const counted = rhythmSound(rhythm, signature('4/4'), 60);
    expect(counted.notes[0]?.start).toBeCloseTo(4);
    expect(counted.clicks?.slice(0, 4).map((c) => c.level)).toEqual([
      'bar',
      'beat',
      'beat',
      'beat',
    ]);
    const heard = rhythmSound(parseRhythm('q q q q q q'), signature('3/4'), 60, {
      downbeats: true,
    });
    expect(heard.clicks).toBeUndefined();
    expect(heard.notes.filter((n) => n.midis[0] === 48).map((n) => n.start)).toEqual([0, 3]);
  });

  it('reads rhythms out, grouping repeats', () => {
    expect(describeEvents(parseRhythm('q 8 8 r8 16 16 h~ h'))).toBe(
      'quarter note, two eighth notes, eighth rest, two 16th notes, half note tied to, half note',
    );
    // Only where notes start counts: a rest or a shorter note before the same next onset sounds alike.
    expect(soundKey(parseRhythm('q r8 8'))).toBe(soundKey(parseRhythm('8. r16 r8 8')));
    expect(soundKey(parseRhythm('q 8~ 8'))).not.toBe(soundKey(parseRhythm('q 8 8')));
  });

  it('uses the right article', () => {
    expect(withArticle('eighth note')).toBe('an eighth note');
    expect(withArticle('16th note')).toBe('a 16th note');
    expect(withArticle('8th note')).toBe('an 8th note');
  });
});

describe('meter questions', () => {
  const params = meterGenerator.parse({
    signatures: ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'],
    ask: ['meter', 'signature'],
  });

  it('needs two time signatures', () => {
    expect(() => meterGenerator.parse({ signatures: ['2/4'] })).toThrow();
  });

  it('names the meter the book gives each time signature', () => {
    const rng = createRng(3);
    for (let i = 0; i < 60; i++) {
      const q: Question<MeterData> = meterGenerator.generate(rng, params, 'read');
      const right = meterGenerator.solve(q);
      if (q.data.ask === 'meter') {
        const meter = meterOf(signature(q.data.signature));
        expect(right).toEqual(choice(meter ? meterName(meter) : ''));
        expect(q.prompt.staff?.rhythm?.timeSignature).toBeDefined();
        expect(q.prompt.staff?.rhythm?.hideTimeSignature).toBeUndefined();
      } else {
        expect(q.prompt.staff?.rhythm?.hideTimeSignature).toBe(true);
        expect(eventsTicks(q.data.rhythm)).toBe(2 * barTicks(signature(q.data.signature)));
      }
      for (const id of wrongIds(q, right)) {
        const r = meterGenerator.check(q, choice(id));
        expect(r.correct).toBe(false);
        expect(r.feedback.message).toContain(`not ${id}`);
        expect(r.confusion?.given).toBe(id);
      }
    }
  });

  it('never offers a time signature the bars would look the same in', () => {
    const p = meterGenerator.parse({ signatures: ['2/2', '4/4'], ask: ['signature'] });
    const rng = createRng(9);
    for (let i = 0; i < 40; i++) {
      const q = meterGenerator.generate(rng, p, 'read');
      const ids = q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];
      const sameBeams =
        JSON.stringify(beamGroups(q.data.rhythm, signature('2/2'))) ===
        JSON.stringify(beamGroups(q.data.rhythm, signature('4/4')));
      expect(ids.length).toBe(sameBeams ? 1 : 2);
    }
  });

  it('plays meter questions with downbeats and no clicks, and tips by kind', () => {
    const q = meterGenerator.generate(createRng(2), params, 'hear');
    expect(q.prompt.timed?.clicks).toBeUndefined();
    expect(q.prompt.staff).toBeUndefined();
    const label = (meterGenerator.solve(q) as { id: string }).id;
    const other = label.startsWith('simple') ? 'compound duple' : 'simple duple';
    expect(meterGenerator.check(q, choice(other)).feedback.message).toContain('twos');
  });

  it('narrows to the confused meters or time signatures', () => {
    expect(
      meterGenerator.focus?.(params, {
        topic: 'meter',
        expected: 'simple triple',
        given: 'compound duple',
      }),
    ).toMatchObject({ signatures: ['3/4', '6/8'], ask: ['meter'] });
    expect(
      meterGenerator.focus?.(params, { topic: 'timeSignature', expected: '3/4', given: '6/8' }),
    ).toMatchObject({ signatures: ['3/4', '6/8'], ask: ['signature'] });
    expect(
      meterGenerator.focus?.(params, { topic: 'meter', expected: 'simple duple', given: 'x' }),
    ).toBeNull();
  });
});

describe('note value questions', () => {
  it('formats beat counts', () => {
    expect(formatBeats(1.5)).toBe('1½');
    expect(formatBeats(2 / 3)).toBe('⅔');
    expect(formatBeats(3)).toBe('3');
    expect(beatWord(0.5)).toBe('½ of a beat');
    expect(beatWord(1)).toBe('1 beat');
    expect(beatWord(2.5)).toBe('2½ beats');
  });

  it('counts beats by the meter’s beat', () => {
    const p = noteValueGenerator.parse({
      kinds: ['beats'],
      signatures: ['3/4', '6/8', '2/2', '3/8', '12/8'],
      maxDots: 2,
    });
    const rng = createRng(4);
    for (let i = 0; i < 80; i++) {
      const q: Question<NoteValueData> = noteValueGenerator.generate(rng, p, 'read');
      const ts = signature(q.data.signature ?? '');
      const shown = eventsOf(q.prompt.staff as Notation)[0] as RhythmEvent;
      expect(Number(q.data.answer)).toBeCloseTo(beatsOf(shown.duration, ts), 3);
      expect(durationTicks(shown.duration)).toBeLessThanOrEqual(barTicks(ts));
      expect(new Set(q.data.choices).size).toBe(q.data.choices.length);
      expect(q.data.choices.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('finds the single note for tied notes and tuplets', () => {
    const p = noteValueGenerator.parse({ kinds: ['sum', 'tuplet'], maxDots: 2, duplets: true });
    const rng = createRng(5);
    for (let i = 0; i < 80; i++) {
      const q = noteValueGenerator.generate(rng, p, 'read');
      const shown = parseRhythm(q.data.shown);
      expect(eventsTicks(parseRhythm(q.data.answer))).toBe(eventsTicks(shown));
      expect(q.data.choices).toContain(q.data.answer);
      for (const id of wrongIds(q, noteValueGenerator.solve(q))) {
        expect(eventsTicks(parseRhythm(id))).not.toBe(eventsTicks(shown));
        const r = noteValueGenerator.check(q, choice(id));
        expect(r.feedback.message).toMatch(/^It's an? /);
        expect(r.confusion?.topic).toBe(`noteValue-${q.data.kind}`);
      }
    }
  });

  it('explains triplets and duplets', () => {
    const p = noteValueGenerator.parse({ kinds: ['tuplet'], duplets: true });
    const rng = createRng(6);
    const messages = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const q = noteValueGenerator.generate(rng, p, 'read');
      messages.add(noteValueGenerator.check(q, noteValueGenerator.solve(q)).feedback.message);
    }
    expect([...messages].some((m) => m.includes('three notes in the time of two'))).toBe(true);
    expect([...messages].some((m) => m.includes('two notes in the time of three'))).toBe(true);
  });

  it('keeps double dots out unless asked for', () => {
    const p = noteValueGenerator.parse({ kinds: ['sum'], maxDots: 0 });
    const rng = createRng(8);
    for (let i = 0; i < 40; i++) {
      const q = noteValueGenerator.generate(rng, p, 'read');
      expect(q.data.answer).not.toContain('.');
      expect(q.data.choices.every((c) => !c.includes('..'))).toBe(true);
    }
  });
});

describe('notation error questions', () => {
  const params = rhythmErrorsGenerator.parse({
    signatures: ['2/4', '3/4', '4/4', '6/8', '9/8', '12/8'],
    errors: ['tooLong', 'tooShort', 'beam', 'hiddenBeat'],
    level: 2,
  });

  it('classifies bars by the engine’s checks', () => {
    const ts = signature('4/4');
    expect(classify(parseRhythm('q q q q'), ts).outcome).toBe('correct');
    expect(classify(parseRhythm('q q q q q'), ts).outcome).toBe('tooLong');
    expect(classify(parseRhythm('q q q'), ts).outcome).toBe('tooShort');
    // Half-bar beaming is a convention, not an error; across the middle it is.
    expect(classify(parseRhythm('8 8 8 8 h'), ts, [[0, 1, 2, 3]]).outcome).toBe('correct');
    expect(classify(parseRhythm('q 8 8 8 8 q'), ts, [[1, 2, 3, 4]]).outcome).toBe('beam');
    expect(classify(parseRhythm('q. h 8'), ts).outcome).toBe('hiddenBeat');
    expect(classify(parseRhythm('q q q'), signature('6/8')).outcome).toBe('hiddenBeat');
  });

  it('shows bars whose problem is the answer, with a fix where there is one', () => {
    const rng = createRng(11);
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const q: Question<RhythmErrorsData> = rhythmErrorsGenerator.generate(rng, params, 'read');
      const d = q.data;
      const ts = signature(d.signature);
      const staff = q.prompt.staff as Notation;
      const beams = staff.rhythm?.beams;
      expect(classify(eventsOf(staff), ts, beams).outcome).toBe(d.outcome);
      seen.add(d.outcome);
      if (d.fixed) expect(notationIssues(d.fixed.rhythm, ts, { bars: 1 })).toEqual([]);
      if (d.outcome === 'hiddenBeat' || d.outcome === 'beam')
        expect(d.marked.length).toBeGreaterThan(0);
      const right = rhythmErrorsGenerator.check(q, rhythmErrorsGenerator.solve(q));
      expect(right.correct).toBe(true);
      for (const id of wrongIds(q, rhythmErrorsGenerator.solve(q))) {
        const r = rhythmErrorsGenerator.check(q, choice(id));
        expect(r.correct).toBe(false);
        expect(r.confusion?.topic).toBe('rhythmNotation');
      }
    }
    expect([...seen].sort()).toEqual(['beam', 'correct', 'hiddenBeat', 'tooLong', 'tooShort']);
  });

  it('never plants a beam grouping that some convention accepts', () => {
    const seen = new Set<string>();
    let planted = 0;
    for (const level of [1, 2, 3] as const) {
      const p = rhythmErrorsGenerator.parse({
        signatures: ['2/4', '3/4', '4/4', '3/8', '6/8', '9/8', '12/8', '2/2'],
        errors: ['beam'],
        level,
      });
      const rng = createRng(level * 7);
      for (let i = 0; i < 200; i++) {
        const d = rhythmErrorsGenerator.generate(rng, p, 'read').data;
        if (d.outcome !== 'beam') continue; // a lone error comes with "correct" bars too
        planted++;
        const ts = signature(d.signature);
        const beams = d.beams ?? [];
        const wrong = beams.filter((g) => !isAcceptedBeamGroup(d.rhythm, g, ts));
        // Exactly one group is wrong, and it's the marked one; every other group stays inside a beat.
        expect(wrong).toEqual([d.marked]);
        const byBeat = beamGroups(d.rhythm, ts);
        for (const g of beams.filter((b) => b !== wrong[0])) {
          expect(byBeat.some((b) => g.every((i) => b.includes(i)))).toBe(true);
        }
        seen.add(d.signature);
      }
    }
    expect(planted).toBeGreaterThan(200);
    expect(seen.size).toBeGreaterThan(5);
  });

  it('explains a beam across the middle of 4/4', () => {
    const q = rhythmErrorsGenerator.generate(createRng(1), params, 'read');
    const d = { ...q.data, outcome: 'beam' as const, signature: '4/4' };
    const rhythm = parseRhythm('q 8 8 8 8 q');
    const middle = { ...q, data: { ...d, rhythm, beams: [[1, 2, 3, 4]], marked: [1, 2, 3, 4] } };
    expect(rhythmErrorsGenerator.check(middle, choice('correct')).feedback.message).toContain(
      'across the middle of the bar',
    );
  });

  it('says how many beats the bar has and holds', () => {
    const p = rhythmErrorsGenerator.parse({ signatures: ['3/4'], errors: ['tooLong'] });
    const rng = createRng(1);
    for (let i = 0; i < 20; i++) {
      const q = rhythmErrorsGenerator.generate(rng, p, 'read');
      if (q.data.outcome !== 'tooLong') continue;
      const message = rhythmErrorsGenerator.check(q, choice('correct')).feedback.message;
      expect(message).toContain('a bar of 3/4 holds 3');
      return;
    }
    throw new Error('no tooLong question');
  });

  it('narrows to the confused problems, leaving out "correct" for two errors', () => {
    expect(
      rhythmErrorsGenerator.focus?.(params, {
        topic: 'rhythmNotation',
        expected: 'Too many beats',
        given: 'A note hides a beat',
      }),
    ).toMatchObject({ errors: ['tooLong', 'hiddenBeat'], includeCorrect: false });
    expect(
      rhythmErrorsGenerator.focus?.(params, {
        topic: 'rhythmNotation',
        expected: 'Written correctly',
        given: 'A beam hides the beat',
      }),
    ).toMatchObject({ errors: ['beam'], includeCorrect: true });
  });
});

describe('rhythm hearing questions', () => {
  const params = rhythmHearingGenerator.parse({ signatures: ['3/4', '4/4', '6/8'], level: 3 });

  it('offers three bars that sound different, and plays the right one', () => {
    const rng = createRng(12);
    for (let i = 0; i < 40; i++) {
      const q: Question<RhythmHearingData> = rhythmHearingGenerator.generate(rng, params, 'hear');
      const d = q.data;
      const ts = signature(d.signature);
      expect(new Set(d.options.map(soundKey)).size).toBe(3);
      for (const o of d.options) expect(isWellWritten(o, ts)).toBe(true);
      const played = d.options[d.answer] as RhythmEvent[];
      const sound = rhythmSound(played, ts, d.bpm);
      expect(q.prompt.timed).toEqual(sound);
      const options = q.input.kind === 'choice' ? q.input.options : [];
      expect(options.map((o) => o.label)).toEqual(['A', 'B', 'C']);
      expect(options.every((o) => o.staff?.rhythm?.timeSignature)).toBe(true);
      for (const id of wrongIds(q, rhythmHearingGenerator.solve(q))) {
        const r = rhythmHearingGenerator.check(q, choice(id));
        expect(r.correct).toBe(false);
        expect(r.feedback.message).toMatch(/differ on beat \d/);
        expect(r.feedback.timed).toEqual(sound);
      }
    }
  });

  it('rejects other answer kinds', () => {
    const q = rhythmHearingGenerator.generate(createRng(1), params, 'hear');
    expect(() => rhythmHearingGenerator.check(q, { kind: 'notes', midis: [] })).toThrow();
    const m = meterGenerator.generate(
      createRng(1),
      meterGenerator.parse({ signatures: ['2/4', '6/8'] }),
      'read',
    );
    expect(() => meterGenerator.check(m, { kind: 'notes', midis: [] })).toThrow();
    const n = noteValueGenerator.generate(
      createRng(1),
      noteValueGenerator.parse({ kinds: ['sum'] }),
      'read',
    );
    expect(() => noteValueGenerator.check(n, { kind: 'notes', midis: [] })).toThrow();
    const e = rhythmErrorsGenerator.generate(
      createRng(1),
      rhythmErrorsGenerator.parse({ signatures: ['4/4'], errors: ['beam'] }),
      'read',
    );
    expect(() => rhythmErrorsGenerator.check(e, { kind: 'notes', midis: [] })).toThrow();
  });
});

// Keep the engine's own bar check honest for the bars the generators make.
it('every generated hearing option fills exactly one bar', () => {
  const p = rhythmHearingGenerator.parse({ signatures: ['2/4', '9/8'], level: 2 });
  const q = rhythmHearingGenerator.generate(createRng(3), p, 'hear');
  const ts = signature(q.data.signature);
  for (const o of q.data.options) expect(eventsTicks(o)).toBe(barTicks(ts));
});
