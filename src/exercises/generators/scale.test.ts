import { clefRange } from '../../engine/notation';
import { formatPitch, parsePitch, type Pitch, pitchToMidi, staffStep } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer, CheckResult, Mode, Question } from '../framework/types';
import { type ScaleData, scaleGenerator as gen, type ScaleParams, stepsOf } from './scale';

const params = (raw: Record<string, unknown>): ScaleParams => gen.parse(raw);
const ps = (text: string): Pitch[] => text.split(' ').map(parsePitch);

const D_HARMONIC = 'D4 E4 F4 G4 A4 Bb4 C#5 D5';
const A_MELODIC = 'A3 B3 C4 D4 E4 F#4 G#4 A4';

function q(mode: Mode, type: ScaleData['type'], notes: string, down = false): Question<ScaleData> {
  return {
    id: 'x',
    generator: 'scale',
    mode,
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data: {
      type,
      clef: 'treble',
      notes: ps(notes),
      down,
      choices: ['naturalMinor', 'harmonicMinor', 'melodicMinor'],
    },
  };
}

const check = (question: Question<ScaleData>, answer: Answer): CheckResult =>
  gen.check(question, answer);
const staff = (notes: string): Answer => ({ kind: 'staff', columns: ps(notes).map((p) => [p]) });

describe('scale params', () => {
  it('needs at least one type and fills defaults', () => {
    expect(params({ types: ['major'] })).toEqual({
      types: ['major'],
      maxAccidentals: 4,
      clefs: ['treble'],
      direction: 'up',
    });
    expect(() => params({ types: [] })).toThrow();
    expect(() => params({ types: ['dorian'] })).toThrow();
  });
});

describe('scale questions', () => {
  it('builds eight notes, tonic to tonic, that fit the clef', () => {
    const rng = createRng(1);
    for (let i = 0; i < 100; i++) {
      const { data } = gen.generate(
        rng,
        params({
          types: ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'],
          maxAccidentals: 7,
          clefs: ['treble', 'bass', 'alto', 'tenor'],
        }),
        'read',
      );
      expect(data.notes).toHaveLength(8);
      const [first, last] = [data.notes[0] as Pitch, data.notes[7] as Pitch];
      expect(pitchToMidi(last) - pitchToMidi(first)).toBe(12);
      const [low, high] = clefRange(data.clef);
      expect(staffStep(first)).toBeGreaterThanOrEqual(staffStep(low));
      expect(staffStep(last)).toBeLessThanOrEqual(staffStep(high));
    }
  });

  it('keeps to the key signatures allowed', () => {
    const rng = createRng(2);
    const tonics = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const { data } = gen.generate(
        rng,
        params({ types: ['naturalMinor'], maxAccidentals: 1 }),
        'read',
      );
      tonics.add(formatPitch(data.notes[0] as Pitch).replace(/\d/, ''));
    }
    expect([...tonics].sort()).toEqual(['A', 'D', 'E']);
  });

  it('builds each mode', () => {
    const rng = createRng(3);
    const p = params({ types: ['major', 'harmonicMinor'] });
    const read = gen.generate(rng, p, 'read');
    expect(read.prompt).toMatchObject({ text: 'Which scale is this?' });
    expect(read.input).toEqual({
      kind: 'choice',
      options: [
        { id: 'major', label: 'major' },
        { id: 'harmonicMinor', label: 'harmonic minor' },
      ],
    });
    const hear = gen.generate(rng, p, 'hear');
    expect(hear.prompt.audio).toHaveLength(8);
    expect(hear.prompt.staff).toBeUndefined();
    const write = gen.generate(rng, p, 'write');
    expect(write.prompt.text).toMatch(
      /^Write the \S+ (major|harmonic minor) scale going up from \S+\d\.$/,
    );
    expect(write.input).toMatchObject({
      kind: 'staff',
      given: [[write.data.notes[0]]],
      maxColumns: 8,
    });
    const play = gen.generate(rng, p, 'play');
    expect(play.input).toEqual({ kind: 'steps', steps: 8, notesPerStep: 1 });
    expect(play.prompt.staff?.columns).toHaveLength(1);
  });

  it('solves every mode', () => {
    const rng = createRng(4);
    for (const mode of gen.modes) {
      for (let i = 0; i < 20; i++) {
        const question = gen.generate(
          rng,
          params({
            types: ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'],
            maxAccidentals: 7,
          }),
          mode,
        );
        expect(check(question, gen.solve(question)).correct).toBe(true);
      }
    }
  });
});

describe('scale steps', () => {
  it('labels whole, half and augmented-2nd steps', () => {
    expect(stepsOf(ps('C4 D4 E4 F4 G4 A4 B4 C5'))).toBe('W W H W W W H');
    expect(stepsOf(ps(D_HARMONIC))).toBe('W H W W H W+H H');
  });
});

describe('scales coming down', () => {
  const down = { types: ['melodicMinor'], direction: 'down' };
  const generate = (mode: Mode, types = down.types) =>
    gen.generate(createRng(5), params({ ...down, types }), mode);

  it('shows and plays the scale up and down, as only then the forms differ', () => {
    for (const mode of ['read', 'hear'] as const) {
      const { data } = generate(mode);
      expect(data.notes).toHaveLength(15);
      expect(stepsOf(data.notes.slice(0, 8))).toBe('W H W W W W H');
      expect(stepsOf(data.notes.slice(7))).toBe('W W H W W H W');
      expect(data.notes[14]).toEqual(data.notes[0]);
    }
    expect(stepsOf(generate('read', ['harmonicMinor']).data.notes.slice(7))).toBe(
      'H W+H H W W H W',
    );
  });

  it('asks for the eight notes from the top, and solves them', () => {
    for (const mode of gen.modes)
      for (let seed = 0; seed < 60; seed++) {
        const p = params({
          types: ['naturalMinor', 'harmonicMinor', 'melodicMinor'],
          direction: 'down',
        });
        const question = gen.generate(createRng(seed), p, mode);
        expect(check(question, gen.solve(question)).correct, question.id).toBe(true);
      }
    const write = generate('write');
    expect(write.prompt.text).toMatch(
      /^Write the \S+ melodic minor scale going down from \S+\d\.$/,
    );
    expect(write.data.notes).toHaveLength(8);
    expect(write.input).toMatchObject({ given: [[write.data.notes[0]]], maxColumns: 8 });
  });

  it('explains the first wrong note', () => {
    const melodic = q('write', 'melodicMinor', 'D5 C5 Bb4 A4 G4 F4 E4 D4', true);
    expect(check(melodic, staff('D5 C5 Bb4 A4 G4 F4 E4 D4')).feedback.message).toBe(
      "Yes: the D melodic minor scale. The key signature of d minor has B♭; melodic minor raises the 6th and 7th only going up, so coming down it's the natural minor.",
    );
    expect(check(melodic, staff('D5 C#5 B4 A4 G4 F4 E4 D4')).feedback.message).toBe(
      "Note 2 (the 7th of the scale) should be C♮, not C♯5: melodic minor raises the 7th only going up; coming down it's the natural minor.",
    );
    expect(check(melodic, staff('D5 C5 Bb4 A4 G4 F#4 E4 D4')).feedback.message).toBe(
      'Note 6 (the 3rd of the scale) should be F♮, not F♯4: the key signature of d minor has B♭.',
    );
    expect(check(melodic, staff('D5 E5')).feedback.message).toBe(
      'Note 2 (the 7th of the scale) should be C5: a scale uses each letter once, in order (after D comes C).',
    );
    expect(check(melodic, staff('D5 C5 Bb4 A4 G4 F4 E4 D5')).feedback.message).toBe(
      'The last note should be D4, not D5: keep going down.',
    );
    const harmonic = q('write', 'harmonicMinor', 'D5 C#5 Bb4 A4 G4 F4 E4 D4', true);
    expect(check(harmonic, staff('D5 C5 Bb4 A4 G4 F4 E4 D4')).feedback.message).toBe(
      'Note 2 (the 7th of the scale) should be C♯, not C5: harmonic minor raises the 7th note.',
    );
  });

  it('gives the steps both ways when naming the scale', () => {
    const both = q('hear', 'melodicMinor', `${A_MELODIC} G4 F4 E4 D4 C4 B3 A3`, true);
    expect(check(both, { kind: 'choice', id: 'naturalMinor' }).feedback.message).toBe(
      "It's melodic minor, not natural minor. Its steps: W H W W W W H going up, W W H W W H W coming down. Melodic minor starts minor (minor 3rd) and ends like major (raised 6th and 7th), then comes down as the natural minor.",
    );
  });
});

describe('checking scales', () => {
  it('read/hear: names the type with its step pattern and a hearing tip', () => {
    const question = q('hear', 'harmonicMinor', D_HARMONIC);
    expect(check(question, { kind: 'choice', id: 'harmonicMinor' }).feedback.message).toBe(
      'Yes: harmonic minor. Its steps: W H W W H W+H H.',
    );
    const wrong = check(question, { kind: 'choice', id: 'naturalMinor' });
    expect(wrong.feedback.message).toBe(
      "It's harmonic minor, not natural minor. Its steps: W H W W H W+H H. Harmonic minor has the wide step (W+H) between the 6th and 7th notes.",
    );
    expect(wrong.confusion).toEqual({
      topic: 'scale',
      expected: 'harmonic minor',
      given: 'natural minor',
    });
  });

  it('write: explains the first wrong note', () => {
    const question = q('write', 'harmonicMinor', D_HARMONIC);
    expect(check(question, staff(D_HARMONIC)).feedback.message).toBe(
      'Yes: the D harmonic minor scale. The key signature of d minor has B♭; harmonic minor raises the 7th note (the leading tone).',
    );
    const natural = check(question, staff('D4 E4 F4 G4 A4 Bb4 C5 D5'));
    expect(natural.feedback.message).toBe(
      'Note 7 should be C♯, not C5: harmonic minor raises the 7th note.',
    );
    expect(natural.confusion).toEqual({
      topic: 'scale:harmonicMinor',
      expected: 'C♯5',
      given: 'C5',
    });
    expect(natural.feedback.given?.columns[6]?.notes[0]?.mark).toBe('wrong');
    expect(natural.feedback.given?.columns[0]?.notes[0]?.mark).toBe('correct');
    expect(check(question, staff('D4 E4 F4 G4 A4 B4 C#5 D5')).feedback.message).toBe(
      'Note 6 should be B♭, not B4: the key signature of d minor has B♭.',
    );
    expect(check(question, staff('D4 E4 F4 G4 A4 A#4 C#5 D5')).feedback.message).toBe(
      'Note 6 should be B♭4: a scale uses each letter once, in order (after A comes B).',
    );
    expect(check(question, staff('D4 E4 F4 G4 A4 Bb4 C#5 D6')).feedback.message).toBe(
      'The top note should be D5, not D6: keep going up.',
    );
    expect(check(question, staff('D4 E4 F4')).feedback.message).toMatch(
      /^The scale has 8 notes, tonic to tonic; you wrote 3\./,
    );
  });

  it('write: a natural sign where the key would add an accidental', () => {
    const question = q('write', 'melodicMinor', A_MELODIC);
    expect(check(question, staff('A3 B3 C4 D4 E4 F4 G#4 A4')).feedback.message).toBe(
      'Note 6 should be F♯, not F4: melodic minor raises the 6th note.',
    );
    const major = q('write', 'major', 'D4 E4 F#4 G4 A4 B4 C#5 D5');
    expect(check(major, staff('D4 E4 F4 G4 A4 B4 C#5 D5')).feedback.message).toBe(
      'Note 3 should be F♯, not F4: the key signature of D major has F♯ C♯.',
    );
    const c = q('write', 'major', 'C4 D4 E4 F4 G4 A4 B4 C5');
    expect(check(c, staff('C4 D4 E4 F#4 G4 A4 B4 C5')).feedback.message).toBe(
      'Note 4 should be F♮, not F♯4: the key of C major has no sharps or flats.',
    );
  });

  it('play: checks the sounds, spelled like the scale', () => {
    const question = q('play', 'melodicMinor', A_MELODIC);
    const midis = ps(A_MELODIC).map(pitchToMidi);
    expect(check(question, { kind: 'steps', steps: midis.map((m) => [m]) }).correct).toBe(true);
    const flat6 = midis.map((m, i) => [i === 5 ? m - 1 : m]);
    const result = check(question, { kind: 'steps', steps: flat6 });
    expect(result.feedback.message).toBe(
      'Note 6 should be F♯, not F4: melodic minor raises the 6th note.',
    );
    expect(
      check(question, { kind: 'steps', steps: [[midis[0] as number]] }).feedback.message,
    ).toMatch(/you played 1\./);
  });

  it('play: hints at the octave buttons for a scale played an octave up', () => {
    const low = q('play', 'major', 'G2 A2 B2 C3 D3 E3 F#3 G3');
    const up = ps('G2 A2 B2 C3 D3 E3 F#3 G3').map((p) => [pitchToMidi(p) + 12]);
    expect(check(low, { kind: 'steps', steps: up }).feedback.message).toMatch(
      /reach down to G2, use its octave-down button/,
    );
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => check(q('read', 'major', A_MELODIC), { kind: 'notes', midis: [] })).toThrow();
  });
});
