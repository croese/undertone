import { staffPosition } from '../../engine/notation';
import { formatPitch, parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer, CheckResult, Mode, Question } from '../framework/types';
import { type NoteData, noteGenerator as gen, type NoteParams } from './note';

const params = (raw: Record<string, unknown> = {}): NoteParams => gen.parse(raw);

function q(mode: Mode, pitch: string, extra: Partial<NoteData> = {}): Question<NoteData> {
  const data: NoteData = { pitch: parsePitch(pitch), clef: 'treble', ask: 'name', ...extra };
  return {
    id: 'x',
    generator: 'note',
    mode,
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data,
  };
}

const check = (question: Question<NoteData>, answer: Answer): CheckResult =>
  gen.check(question, answer);

describe('note params', () => {
  it('fills defaults and rejects bad values', () => {
    expect(params()).toEqual({ clefs: ['treble'], ledgerLines: 0, maxAccidental: 0, ask: 'name' });
    expect(() => params({ ledgerLines: 5 })).toThrow();
    expect(() => params({ clefs: ['soprano'] })).toThrow();
  });
});

describe('note questions', () => {
  it('stays on the staff, or within the ledger lines asked for', () => {
    for (const ledgerLines of [0, 2]) {
      const rng = createRng(ledgerLines + 1);
      for (let i = 0; i < 200; i++) {
        const { data } = gen.generate(
          rng,
          params({ ledgerLines, clefs: ['treble', 'bass', 'alto', 'tenor'] }),
          'read',
        );
        expect(Math.abs(staffPosition(data.pitch, data.clef))).toBeLessThanOrEqual(
          4 + 2 * ledgerLines,
        );
      }
    }
  });

  it('only uses accidentals when allowed, and keeps about half natural', () => {
    const rng = createRng(3);
    const plain = Array.from({ length: 100 }, () => gen.generate(rng, params(), 'read').data.pitch);
    expect(plain.every((p) => p.accidental === 0)).toBe(true);
    const mixed = Array.from(
      { length: 400 },
      () => gen.generate(rng, params({ maxAccidental: 2 }), 'read').data.pitch,
    );
    const naturals = mixed.filter((p) => p.accidental === 0).length;
    expect(naturals).toBeGreaterThan(150);
    expect(naturals).toBeLessThan(250);
    expect(mixed.some((p) => Math.abs(p.accidental) === 2)).toBe(true);
  });

  it('builds each mode: name buttons with letter keys, register buttons, staff, piano', () => {
    const rng = createRng(4);
    const read = gen.generate(rng, params({ maxAccidental: 1 }), 'read');
    expect(read.prompt.staff?.columns[0]?.notes[0]?.pitch).toEqual(read.data.pitch);
    expect(read.input.kind === 'choice' && read.input.options.map((o) => o.key)).toEqual([
      'c',
      'd',
      'e',
      'f',
      'g',
      'a',
      'b',
    ]);
    const reg = gen.generate(rng, params({ ask: 'register' }), 'read');
    expect(reg.prompt.text).toBe('Which octave is this note in?');
    expect(reg.input.kind === 'choice' && reg.input.options.map((o) => Number(o.id))).toEqual(
      [-1, 0, 1].map((d) => reg.data.pitch.octave + d),
    );
    const write = gen.generate(rng, params(), 'write');
    expect(write.prompt.text).toBe(`Write ${formatPitch(write.data.pitch)} on the treble staff.`);
    expect(write.input).toMatchObject({ kind: 'staff', maxColumns: 1, maxNotesPerColumn: 1 });
    expect(gen.generate(rng, params(), 'play').input).toEqual({ kind: 'notes', count: 1 });
  });

  it('labels name options with the note accidental, in words for screen readers', () => {
    const rng = createRng(9);
    let question = gen.generate(rng, params({ maxAccidental: 1 }), 'read');
    while (question.data.pitch.accidental !== -1)
      question = gen.generate(rng, params({ maxAccidental: 1 }), 'read');
    const option = question.input.kind === 'choice' ? question.input.options[0] : undefined;
    expect(option).toMatchObject({ label: 'C♭', longLabel: 'C flat' });
  });

  it('solves every mode', () => {
    const rng = createRng(5);
    for (const mode of gen.modes) {
      for (const ask of ['name', 'register'] as const) {
        const question = gen.generate(rng, params({ ask, maxAccidental: 2, ledgerLines: 2 }), mode);
        expect(gen.check(question, gen.solve(question)).correct).toBe(true);
      }
    }
  });
});

describe('checking note answers', () => {
  it('names: says where the note is, with the memory aid', () => {
    expect(check(q('read', 'A4'), { kind: 'choice', id: 'A' }).feedback.message).toBe(
      'Yes: A4, on the 2nd space (treble clef spaces, bottom to top: F A C E).',
    );
    const wrong = check(q('read', 'Bb4'), { kind: 'choice', id: 'C' });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toBe(
      "It's B♭, not C♭: it's on the 3rd line (treble clef lines, bottom to top: E G B D F).",
    );
    expect(wrong.confusion).toEqual({ topic: 'note:treble', expected: 'B♭4', given: 'C♭' });
  });

  it('registers: explains where octave numbers change', () => {
    const question = q('read', 'B3', { ask: 'register', clef: 'bass' });
    expect(check(question, { kind: 'choice', id: '3' }).correct).toBe(true);
    const wrong = check(question, { kind: 'choice', id: '4' });
    expect(wrong.feedback.message).toBe(
      "It's B3, not B4. Octave numbers change at C, and middle C is C4.",
    );
    expect(wrong.confusion).toMatchObject({ topic: 'note:bass', given: 'B4' });
  });

  it('written notes: octave, enharmonic, accidental and position mistakes each get their own message', () => {
    const question = q('write', 'F#4');
    const write = (...notes: string[]) =>
      check(question, { kind: 'staff', columns: [notes.map(parsePitch)] });
    expect(write('F#4').correct).toBe(true);
    expect(write('F#5').feedback.message).toMatch(/^F♯5 is an octave too high\. Octave numbers/);
    expect(write('Gb4').feedback.message).toBe(
      "G♭4 sounds the same, but it's written with the letter G; write it with F.",
    );
    expect(write('F4').feedback.message).toBe(
      'Right line or space, wrong accidental: F4 instead of F♯4.',
    );
    expect(write('A4').feedback.message).toMatch(
      /^A4 is on the 2nd space .*F♯4 goes on the 1st space/,
    );
    expect(write('A4').feedback.given?.columns[0]?.notes[0]).toMatchObject({ mark: 'wrong' });
    expect(check(question, { kind: 'staff', columns: [] }).feedback.message).toBe(
      'Write F♯4 on the staff.',
    );
    expect(write('F#4', 'A4').feedback.message).toBe('Write just one note: F♯4.');
  });

  it('played notes: octave and distance', () => {
    const question = q('play', 'E4');
    const play = (...midis: number[]) => check(question, { kind: 'notes', midis });
    const e4 = pitchToMidi(question.data.pitch);
    expect(play(e4).correct).toBe(true);
    expect(play(e4 + 12).feedback.message).toMatch(/^Right note, wrong octave: you played E5\./);
    expect(play(e4 + 1).feedback.message).toMatch(
      /^You played F4, 1 half step too high\. This is E4/,
    );
    expect(play(e4 - 2).feedback.message).toMatch(/^You played D4, 2 half steps too low/);
    expect(play(e4, e4 + 3).feedback.message).toBe('Play just one note: E4.');
    expect(play().correct).toBe(false);
  });

  it('played notes: hints at the octave buttons for low notes', () => {
    const low = q('play', 'E2', { clef: 'bass' });
    expect(check(low, { kind: 'notes', midis: [52] }).feedback.message).toMatch(
      /^Right note, wrong octave: you played E3\..*reach down to E2, use its octave-down button/,
    );
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => check(q('read', 'C4'), { kind: 'steps', steps: [] })).toThrow();
  });
});
