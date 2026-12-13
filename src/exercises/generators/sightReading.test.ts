import { key, keySignature, signatureCount } from '../../engine/key';
import { staffPosition } from '../../engine/notation';
import { parsePitch, type Pitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer, CheckResult, Question } from '../framework/types';
import {
  type SightReadingData,
  sightReadingGenerator as gen,
  type SightReadingParams,
} from './sightReading';

const params = (raw: Record<string, unknown> = {}): SightReadingParams => gen.parse(raw);

function q(steps: string[], tonic = 'C'): Question<SightReadingData> {
  const data: SightReadingData = {
    clef: 'treble',
    key: key(tonic, 'major'),
    steps: steps.map((s) => s.split('+').map(parsePitch)),
  };
  return {
    id: 'x',
    generator: 'sightReading',
    mode: 'play',
    prompt: { text: '' },
    input: { kind: 'steps', steps: steps.length, notesPerStep: 1 },
    data,
  };
}

const midis = (s: string) => s.split('+').map((t) => pitchToMidi(parsePitch(t)));
const play = (question: Question<SightReadingData>, ...steps: string[]): CheckResult =>
  gen.check(question, { kind: 'steps', steps: steps.map(midis) } satisfies Answer);

describe('sight-reading params', () => {
  it('fills defaults and rejects bad values', () => {
    expect(params()).toEqual({
      clefs: ['treble'],
      length: [1, 1],
      chordSize: 1,
      maxLeap: 2,
      maxKeyAccidentals: 0,
      ledgerLines: 0,
    });
    expect(() => params({ length: [4, 2] })).toThrow(/minimum/);
    expect(() => params({ chordSize: 4 })).toThrow();
  });
});

describe('sight-reading questions', () => {
  it('writes diatonic patterns in range, with the leaps and keys asked for', () => {
    const rng = createRng(1);
    const p = params({
      clefs: ['treble', 'bass'],
      length: [4, 6],
      maxLeap: 3,
      maxKeyAccidentals: 2,
      ledgerLines: 1,
    });
    for (let i = 0; i < 100; i++) {
      const question = gen.generate(rng, p, 'play');
      const { steps, key: k, clef } = question.data;
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(steps.length).toBeLessThanOrEqual(6);
      expect(Math.abs(signatureCount(k))).toBeLessThanOrEqual(2);
      const inKey = keySignature(k).accidentals;
      const positions = steps.map((s) => staffPosition(s[0] as Pitch, clef));
      for (const [j, pos] of positions.entries()) {
        expect(Math.abs(pos)).toBeLessThanOrEqual(6);
        if (j > 0) expect(Math.abs(pos - (positions[j - 1] as number))).toBeLessThanOrEqual(3);
        const note = steps[j]?.[0] as Pitch;
        const sigAccidental = inKey.find((a) => a.letter === note.letter)?.accidental ?? 0;
        expect(note.accidental).toBe(sigAccidental);
      }
      expect(question.prompt.staff?.keySignature).toEqual(k);
      expect(question.input).toEqual({ kind: 'steps', steps: steps.length, notesPerStep: 1 });
    }
  });

  it('stacks chords in thirds and asks for them one per step', () => {
    const rng = createRng(2);
    const question = gen.generate(rng, params({ chordSize: 3, length: [2, 2] }), 'play');
    expect(question.prompt.text).toBe('Play these 2 chords, left to right.');
    expect(question.input).toEqual({ kind: 'steps', steps: 2, notesPerStep: 3 });
    for (const chord of question.data.steps) {
      const pos = chord.map((p) => staffPosition(p, question.data.clef));
      expect(pos).toEqual([pos[0], (pos[0] as number) + 2, (pos[0] as number) + 4]);
    }
    expect(gen.generate(rng, params(), 'play').prompt.text).toBe('Play this note.');
    expect(gen.generate(rng, params({ chordSize: 3 }), 'play').prompt.text).toBe(
      'Play this chord.',
    );
    expect(gen.generate(rng, params({ length: [3, 3] }), 'play').prompt.text).toBe(
      'Play these 3 notes, left to right.',
    );
  });

  it('solves its questions', () => {
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) {
      const question = gen.generate(
        rng,
        params({ length: [1, 5], chordSize: (i % 3) + 1, maxKeyAccidentals: 7 }),
        'play',
      );
      expect(gen.check(question, gen.solve(question)).correct).toBe(true);
    }
  });
});

describe('checking sight-reading', () => {
  it('accepts the right notes, in order, chords in any octave doubling-free order', () => {
    expect(play(q(['C4']), 'C4').feedback.message).toBe('Yes: C4.');
    const melody = q(['C4', 'E4', 'D4']);
    const right = play(melody, 'C4', 'E4', 'D4');
    expect(right.correct).toBe(true);
    expect(right.feedback.message).toBe('Yes: all 3 right.');
    expect(play(q(['C4+E4+G4']), 'G4+C4+E4').correct).toBe(true);
  });

  it('points at the first wrong step and marks it', () => {
    const melody = q(['C4', 'E4', 'D4']);
    const wrong = play(melody, 'C4', 'F4', 'D4');
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toBe('Step 2: you played F4; written is E4.');
    expect(wrong.confusion).toEqual({ topic: 'note:treble', expected: 'E4', given: 'F4' });
    expect(wrong.feedback.given?.columns.map((c) => c.notes[0]?.mark)).toEqual([
      'correct',
      'wrong',
      'correct',
    ]);
    expect(play(q(['C4+E4+G4']), 'C4+F4+G4').confusion).toBeUndefined();
    expect(play(q(['C4']), 'D4').feedback.message).toBe('You played D4; written is C4.');
  });

  it('reminds about the key signature when a note it alters is played natural', () => {
    const inD = q(['D4', 'F#4'], 'D');
    expect(play(inD, 'D4', 'F4').feedback.message).toBe(
      'Step 2: you played F4; written is F♯4. Remember the key signature (D major: F♯ C♯): every F is F♯.',
    );
  });

  it('hints at the octave buttons when low notes come out an octave up', () => {
    const bass = { ...q(['C3', 'G2']), data: { ...q(['C3', 'G2']).data, clef: 'bass' as const } };
    expect(play(bass, 'C3', 'G3').feedback.message).toMatch(
      /^Step 2: you played G3; written is G2\. If your keyboard doesn't reach down to G2/,
    );
  });

  it('counts steps', () => {
    expect(play(q(['C4', 'D4']), 'C4').feedback.message).toBe('There are 2 steps; you played 1.');
    expect(play(q(['C4']), 'C4', 'D4').feedback.message).toBe('There is 1 step; you played 2.');
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(q(['C4']), { kind: 'notes', midis: [60] })).toThrow();
  });
});
