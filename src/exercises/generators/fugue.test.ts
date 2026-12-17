import { fugueAnswer, type MelodyNote, realAnswer } from '../../engine/fugue';
import { createRng } from '../framework/rng';
import type { Answer } from '../framework/types';
import { fugueSubject } from '../fugueThemes';
import { fugueGenerator } from './fugue';

const params = (subjects: string[]) => fugueGenerator.parse({ subjects });
const ask = (id: string, mode: 'read' | 'hear' | 'write') =>
  fugueGenerator.generate(createRng(1), params([id]), mode);

/** A melody as the melody entry gives it back. */
const entry = (notes: readonly MelodyNote[]): Answer => ({
  kind: 'melody',
  columns: notes.flatMap((n) => (n.pitch ? [[n.pitch]] : [])),
  events: notes.map((n) => ({ duration: n.duration, ...(n.pitch ? {} : { rest: true }) })),
});
const octaveDown = (notes: readonly MelodyNote[]) =>
  notes.map((n) => (n.pitch ? { ...n, pitch: { ...n.pitch, octave: n.pitch.octave - 1 } } : n));

describe('fugue answers: real or tonal', () => {
  it('rejects unknown subjects', () => {
    expect(() => fugueGenerator.parse({ subjects: ['nope'] })).toThrow(/nope/);
  });

  it('read: shows subject and answer, and explains a tonal answer', () => {
    const q = ask('g-major', 'read');
    expect(q.prompt.staff?.lines?.map((l) => l.name)).toEqual(['Subject', 'Answer']);
    expect(fugueGenerator.check(q, fugueGenerator.solve(q)).correct).toBe(true);
    const wrong = fugueGenerator.check(q, { kind: 'choice', id: 'real' });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toMatch(/tonal: the subject's head, G4–D5, has 5̂ \(D\)/);
    expect(wrong.confusion).toEqual({
      topic: 'fugueAnswer',
      expected: 'Tonal answer',
      given: 'Real answer',
    });
    // The changed note is marked in the answer.
    expect(wrong.feedback.answer.lines?.[1]?.notes[1]?.mark).toBe('expected');
  });

  it('hear: plays both, shows neither, and explains a real answer', () => {
    const q = ask('f-major', 'hear');
    expect(q.prompt.staff).toBeUndefined();
    expect(q.prompt.timed?.notes.length).toBe(20);
    const wrong = fugueGenerator.check(q, { kind: 'choice', id: 'tonal' });
    expect(wrong.feedback.message).toMatch(/real: the subject starts on 3̂/);
  });

  describe('write', () => {
    const subject = (id: string) => fugueSubject(id)?.notes ?? [];
    const answerTo = (id: string) => {
      const s = fugueSubject(id);
      if (!s) throw new Error(id);
      return fugueAnswer(s.notes, s.key).notes;
    };

    it('takes the answer at any octave', () => {
      const q = ask('a-minor', 'write');
      expect(q.input.kind).toBe('melody');
      expect(fugueGenerator.check(q, fugueGenerator.solve(q)).correct).toBe(true);
      expect(fugueGenerator.check(q, entry(octaveDown(answerTo('a-minor')))).correct).toBe(true);
    });

    it('explains a real answer written for a tonal subject', () => {
      const q = ask('a-minor', 'write');
      const r = fugueGenerator.check(q, entry(realAnswer(subject('a-minor'))));
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toMatch(
        /Note 2 \(B5\) answers the subject's E5, 5̂ in its head: a tonal answer answers it with 1̂, A5, not B5/,
      );
      expect(r.confusion?.given).toBe('Real answer');
      expect(r.feedback.given?.lines?.[0]?.notes[1]?.mark).toBe('wrong');
    });

    it('explains a 5̂ after the head answered by 1̂', () => {
      // C major: C D E F G…: the G (note 5) is after the head, so it's answered by D, not C.
      const q = ask('c-major', 'write');
      const answer = answerTo('c-major').map((n, i) =>
        i === 4 ? { ...n, pitch: { letter: 'C' as const, accidental: 0, octave: 5 } } : n,
      );
      const r = fugueGenerator.check(q, entry(answer));
      expect(r.feedback.message).toMatch(
        /Note 5 \(C5\) answers the subject's G4: that 5̂ comes after the head/,
      );
      expect(r.confusion).toEqual({
        topic: 'fugueAnswer',
        expected: 'Real answer',
        given: 'Tonal answer',
      });
    });

    it('wants the subject’s rhythm, and something written', () => {
      const q = ask('d-minor', 'write');
      const notes = answerTo('d-minor');
      // Two eighths become a quarter and a missing note.
      const changed = [
        { ...notes[0], duration: { value: 'q', dots: 0 } } as MelodyNote,
        ...notes.slice(2),
      ];
      const r = fugueGenerator.check(q, entry(changed));
      expect(r.feedback.message).toMatch(/the subject’s rhythm/);
      expect(
        fugueGenerator.check(q, { kind: 'melody', columns: [], events: [] }).feedback.message,
      ).toMatch(/Nothing was written/);
    });
  });
});
