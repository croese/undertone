// The M9d drills: naming and writing row forms, and minimalist processes.
import { describe, expect, it } from 'vitest';
import { pitchClass, pitchToMidi } from '../../engine/pitch';
import { rotate } from '../../engine/process';
import { formsMatching, isRow, rowForm, ROW_KINDS } from '../../engine/toneRow';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { rowMelody } from '../rows';
import { processGenerator as processes } from './process';
import { rowFormGenerator as naming } from './rowForm';
import { rowWriteGenerator as writing, type RowWriteData } from './rowWrite';

const seeds = (n: number) => Array.from({ length: n }, (_, i) => createRng(i + 1));
const OP25 = [4, 5, 7, 1, 6, 3, 8, 2, 11, 0, 9, 10];

describe.each(['rows.forms', 'rows.write', 'minimalism.processes'])('%s', (id) => {
  it('checks its own answers in every tier and mode, with each answer offered once', () => {
    const drill = DRILLS.find((d) => d.id === id);
    if (!drill) throw new Error('no drill');
    const gen = drill.generator;
    for (const tier of drill.tiers)
      for (const mode of drill.modes)
        for (const rng of seeds(120)) {
          const q = gen.generate(rng, tier.params, mode);
          const a = gen.solve(q);
          const r = gen.check(q, a);
          expect(r.correct, q.id).toBe(true);
          expect(r.feedback.message).toMatch(/^Yes/);
          expect(r.feedback.message).not.toMatch(/undefined|NaN/);
          if (a.kind !== 'choice' || q.input.kind !== 'choice') continue;
          const ids = q.input.options.map((o) => o.id);
          expect(new Set(ids).size, q.id).toBe(ids.length);
          expect(ids.length).toBeGreaterThanOrEqual(4);
          expect(ids.filter((x) => gen.check(q, { kind: 'choice', id: x }).correct)).toEqual([
            a.id,
          ]);
          for (const x of ids.filter((i) => i !== a.id)) {
            const wrong = gen.check(q, { kind: 'choice', id: x });
            expect(wrong.feedback.message).not.toMatch(/undefined|NaN/);
            expect(wrong.confusion?.expected).not.toBe(wrong.confusion?.given);
          }
        }
  }, 60_000);
});

describe('naming forms', () => {
  it('every question has one name, and the staff shows that form', () => {
    for (const ask of ['kind', 'form'])
      for (const length of [5, 12])
        for (const rng of seeds(200)) {
          const q = naming.generate(rng, naming.parse({ ask, length }), 'read');
          const [, under] = q.prompt.staff?.lines ?? [];
          const shown = under?.notes.map((n) => (n.pitch ? pitchClass(n.pitch) : -1)) ?? [];
          expect(formsMatching(q.data.row, shown)).toEqual([q.data.form]);
          expect(under?.notes.map((n) => n.below)).toEqual(shown.map(String));
          expect(under?.name).toBe('?');
        }
  });

  it('by ear, the four forms keep, turn over or reverse the tune', () => {
    const steps = (kind: (typeof ROW_KINDS)[number]) => {
      const midis = rowMelody([0, 4, 3, 9, 7], { kind, n: 2 })?.map(pitchToMidi) ?? [];
      return midis.slice(1).map((m, i) => m - (midis[i] ?? 0));
    };
    const p = steps('P');
    expect(p).toEqual([4, -1, -6, -2]);
    expect(steps('I')).toEqual(p.map((s) => -s));
    expect(steps('R')).toEqual([...p].reverse().map((s) => -s));
    expect(steps('RI')).toEqual([...p].reverse());
    const q = naming.generate(createRng(1), naming.parse({ ask: 'form' }), 'hear');
    expect(q.data.ask).toBe('kind');
    expect(q.prompt.staff).toBeUndefined();
    const back = { ...q, data: { ...q.data, form: { kind: 'R' as const, n: 3 } } };
    expect(naming.check(back, naming.solve(back)).feedback.message).toContain(
      'The same tune played from the end.',
    );
  });

  it('explains a number read off the wrong end', () => {
    const q = naming.generate(createRng(1), naming.parse({ ask: 'form' }), 'read');
    const data = { ...q.data, row: OP25, form: { kind: 'R' as const, n: 4 } };
    const r = naming.check({ ...q, data }, { kind: 'choice', id: 'R10' });
    expect(r.feedback.message).toContain(
      'It’s R₄. 10 is its first note; R is numbered by the last.',
    );
    expect(r.feedback.message).toContain('Read it backwards: 4, 5, 7, 1…');
    expect(r.confusion?.topic).toBe('rowNumber');
  });
});

describe('writing forms', () => {
  const ask = (kind: string, n: number, mode: 'read' | 'write' | 'play' = 'read') => {
    const q = writing.generate(createRng(1), writing.parse({ kinds: [kind] }), mode);
    const data: RowWriteData = { row: OP25, form: { kind, n } as RowWriteData['form'] };
    return { ...q, data } satisfies Question<RowWriteData>;
  };
  const reply = (q: Question<RowWriteData>, values: number[]) =>
    writing.check(q, { kind: 'numbers', values });

  it('says what went wrong', () => {
    const p = (kind: 'P' | 'I' | 'R' | 'RI', n: number) => rowForm(OP25, { kind, n });
    const given = (q: Question<RowWriteData>, v: number[]) => reply(q, v).confusion?.given;
    const first = [...p('P', 0)].reverse();
    const startsOn2 = first.map((x) => (x - (first[0] ?? 0) + 2 + 24) % 12);
    expect(startsOn2[0]).toBe(2);
    expect(given(ask('R', 2), startsOn2)).toBe('By the first note');
    expect(given(ask('I', 8), p('P', 8))).toBe('Not inverting');
    expect(given(ask('RI', 8), p('R', 8))).toBe('Not inverting');
    expect(given(ask('RI', 8), p('I', 8))).toBe('Forwards');
    const twice = p('I', 8);
    twice[3] = twice[2] ?? 0;
    const r = reply(ask('I', 8), twice);
    expect(r.confusion).toBeUndefined();
    expect(r.feedback.message).toContain('Note 4 should be 11, not 5. You used 5 twice');
    expect(r.feedback.message).toContain('take each number of the row from 12 (4 + 8)');
  });

  it('names the rules that work only for a row starting on 0, whatever the kind', () => {
    const texts = {
      P: 'You added 8 to',
      R: 'You added 8 to',
      I: 'You took each number from 8,',
      RI: 'You took each number from 8,',
    };
    for (const kind of ROW_KINDS) {
      const line = OP25.map((x) => (kind.endsWith('I') ? 8 - x + 12 : x + 8) % 12);
      const r = reply(ask(kind, 8), kind.startsWith('R') ? line.reverse() : line);
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toContain(texts[kind]);
      expect(r.feedback.message).toContain('This one starts on 4.');
      expect(r.confusion?.given).toBe(kind.endsWith('I') ? 'From n' : 'Adding n');
    }
  });

  it('names them before “you started on that number”, which can match by chance', () => {
    // A row from 4 to 0: n + each number, or n − each number, then starts on n when read backwards.
    const row = [4, 5, 7, 1, 6, 3, 8, 2, 11, 10, 9, 0];
    for (const kind of ['R', 'RI'] as const) {
      const q = ask(kind, 8);
      const line = row.map((x) => (kind === 'RI' ? 8 - x + 12 : x + 8) % 12).reverse();
      expect(line[0]).toBe(8);
      const r = reply({ ...q, data: { ...q.data, row } }, line);
      expect(r.confusion?.given).toBe(kind === 'RI' ? 'From n' : 'Adding n');
      expect(r.feedback.message).not.toContain('You started on that number');
    }
  });

  it('the rule in the feedback gives the answer', () => {
    for (const rng of seeds(300)) {
      const q = writing.generate(rng, writing.parse({ kinds: [...ROW_KINDS] }), 'read');
      const { row, form } = q.data;
      const { message } = writing.check(q, writing.solve(q)).feedback;
      const from = /take each number of the row from (\d+)/.exec(message);
      const add = /add (\d+) to each/.exec(message);
      let out = row.map((x) =>
        from ? (Number(from[1]) - x + 24) % 12 : (x + Number(add?.[1] ?? 0)) % 12,
      );
      if (message.includes('read it backwards')) out = [...out].reverse();
      expect(out, message).toEqual(rowForm(row, form));
      expect(isRow(out)).toBe(true);
    }
  });

  it('takes any octaves on the staff and the keyboard', () => {
    const want = rowForm(OP25, { kind: 'RI', n: 10 });
    const steps = want.map((x, i) => [36 + x + 12 * (i % 4)]);
    expect(writing.check(ask('RI', 10, 'play'), { kind: 'steps', steps }).correct).toBe(true);
    const q = ask('RI', 10, 'write');
    const a = writing.solve(q);
    if (a.kind !== 'staff') throw new Error('wrong kind');
    const columns = a.columns.map((c, i) => c.map((x) => ({ ...x, octave: 3 + (i % 3) })));
    expect(writing.check(q, { kind: 'staff', columns }).correct).toBe(true);
    const short = writing.check(q, { kind: 'staff', columns: columns.slice(0, 5) });
    expect(short.feedback.message).toContain('You gave 5 of the 12 notes');
  });
});

describe('processes', () => {
  it('a shift has one answer, and the second part starts that far in', () => {
    for (const [size, repeats] of [
      [6, false],
      [8, true],
    ] as const)
      for (const rng of seeds(200)) {
        const q = processes.generate(rng, processes.parse({ ask: 'shift', size, repeats }), 'read');
        const [first, later] = (q.prompt.staff?.lines ?? []).map((l) =>
          l.notes.map((n) => (n.pitch ? pitchToMidi(n.pitch) : 0)),
        );
        const matches = (first ?? []).flatMap((_, k) =>
          rotate(first ?? [], k).join() === later?.join() ? [k] : [],
        );
        expect(matches).toEqual([q.data.shift]);
        expect(new Set(first).size < size).toBe(repeats);
      }
  });

  it('says when the shift was counted the wrong way round', () => {
    const q = processes.generate(createRng(2), processes.parse({ ask: 'shift', size: 6 }), 'read');
    const data = { ...q.data, shift: 2 };
    const r = processes.check({ ...q, data }, { kind: 'choice', id: '4' });
    expect(r.feedback.message).toMatch(/^It’s 2 notes ahead\. You counted back round/);
  });

  it('says which octave when a letter comes in two', () => {
    const q = processes.generate(createRng(2), processes.parse({ ask: 'shift', size: 6 }), 'read');
    const message = (pattern: string[], shift: number) =>
      processes.check(
        { ...q, data: { ...q.data, pattern, shift } },
        { kind: 'choice', id: String(shift) },
      ).feedback.message;
    expect(message(['G4', 'E4', 'B4', 'E5', 'D5', 'A4'], 1)).toContain(
      'It starts low E, B, high E, which is note 2 of the pattern onwards. The pattern has a high E too',
    );
    expect(message(['G4', 'E5', 'B4', 'E5', 'E4', 'A4'], 1)).toContain(
      'It starts high E, B, high E, which is note 2 of the pattern onwards. High E comes more than once',
    );
    expect(message(['G4', 'E4', 'B4', 'D5', 'C5', 'A4'], 1)).toContain(
      'It starts E, B, D, which is note 2 of the pattern onwards.',
    );
    expect(message(['G4', 'E4', 'B4', 'D5', 'C5', 'A4'], 1)).not.toMatch(/too|low|high/);
  });

  it('never gives two different notes one name', () => {
    for (const rng of seeds(300)) {
      const q = processes.generate(
        rng,
        processes.parse({ ask: 'shift', size: 8, repeats: true }),
        'read',
      );
      const { pattern, shift } = q.data;
      const { message } = processes.check(q, processes.solve(q)).feedback;
      const said = /It starts ([^.]*?), which/.exec(message)?.[1]?.split(', ') ?? [];
      rotate(pattern, shift)
        .slice(0, 3)
        .forEach((p, i) => {
          const both = new Set(pattern.filter((x) => x.startsWith(p.slice(0, -1)))).size > 1;
          expect(said[i], message).toMatch(both ? /^(low|high) [A-G]$/ : /^[A-G]$/);
        });
    }
  });

  it('the beams group the versions', () => {
    const q = processes.generate(
      createRng(3),
      processes.parse({ ask: 'process', kinds: ['additive', 'rotation'] }),
      'read',
    );
    const add = { ...q, data: { ...q.data, kind: 'additive' as const } };
    const { answer } = processes.check(add, { kind: 'choice', id: 'additive' }).feedback;
    expect(answer.rhythm?.beams?.map((b) => b.length)).toEqual([3, 4, 5]);
    expect(answer.columns).toHaveLength(12);
  });
});
