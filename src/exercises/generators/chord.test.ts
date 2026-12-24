import { chordTones, isSeventhChord, parseChordSymbol } from '../../engine/chord';
import { staffPosition } from '../../engine/notation';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer, Mode, Question } from '../framework/types';
import { type ChordData, chordGenerator as gen, type ChordParams } from './chord';
import { placeChord } from './harmony';

const params = (raw: Record<string, unknown>): ChordParams => gen.parse(raw);

function q(
  mode: Mode,
  symbol: string,
  ask: ChordData['ask'] = 'quality',
  choices: string[] = [],
): Question<ChordData> {
  const chord = parseChordSymbol(symbol);
  return {
    id: 'x',
    generator: 'chord',
    mode,
    prompt: { text: '' },
    input: { kind: 'choice', options: [] },
    data: { chord, clef: 'treble', voicing: placeChord(chord, 'treble'), ask, choices },
  };
}
const check = (question: Question<ChordData>, answer: Answer) => gen.check(question, answer);

describe('chord params', () => {
  it('needs qualities and fills defaults', () => {
    expect(params({ qualities: ['maj'] })).toEqual({
      qualities: ['maj'],
      maxInversion: 0,
      ask: 'quality',
      maxRootAccidental: 1,
      clefs: ['treble'],
    });
    expect(() => params({ qualities: [] })).toThrow();
    expect(() => params({ qualities: ['maj6'] })).toThrow();
  });
});

describe('sus chords (book 6.5)', () => {
  it('are always in root position, even when inversions are allowed', () => {
    const p = params({ qualities: ['sus2', 'sus4'], maxInversion: 2 });
    for (let seed = 1; seed <= 40; seed++) {
      const question = gen.generate(createRng(seed), p, 'read');
      expect(question.data.chord.inversion).toBe(0);
    }
  });

  it('are told apart by ear from the lowest note, which is the root', () => {
    const p = params({ qualities: ['maj', 'sus2', 'sus4'] });
    for (let seed = 0; seed < 60; seed++) {
      const question = gen.generate(createRng(seed), p, 'hear');
      const { audio, text } = question.prompt;
      const [chord = [], ...broken] = audio ?? [];
      const { quality } = question.data.chord;
      const first = (broken[1]?.[0] ?? 0) - (broken[0]?.[0] ?? 0);
      expect(first).toBe({ maj: 4, sus2: 2, sus4: 5 }[quality as 'maj' | 'sus2' | 'sus4']);
      expect(Math.min(...chord)).toBe(broken[0]?.[0]);
      expect(text).toBe('Which chord do you hear? The root is the lowest note.');
      expect(check(question, gen.solve(question)).correct).toBe(true);
    }
  });

  it('offer no slash-chord symbols for a sus chord', () => {
    const p = params({ qualities: ['maj', 'sus4'], ask: 'symbol', maxInversion: 2 });
    for (let seed = 1; seed <= 40; seed++) {
      const question = gen.generate(createRng(seed), p, 'read');
      if (question.data.chord.quality !== 'sus4') continue;
      expect(question.data.choices.filter((c) => c.includes('sus4/'))).toEqual([]);
    }
  });

  it('explain the 2nd or 4th that replaces the 3rd', () => {
    expect(check(q('read', 'Dsus4'), { kind: 'choice', id: 'sus4' }).feedback.message).toBe(
      'Yes: sus4. D–G–A is a suspended 4th (sus4) chord: a perfect 4th and a perfect 5th above the root, and no 3rd.',
    );
    const wrong = check(q('read', 'Bsus2'), { kind: 'choice', id: 'maj' });
    expect(wrong.feedback.message).toMatch(
      /^It's sus2, not major\. B–C♯–F♯ is a suspended 2nd \(sus2\) chord: a major 2nd and a perfect 5th above the root, and no 3rd\./,
    );
  });
});

describe('chord questions', () => {
  it('stays within the qualities, inversions and accidentals asked for', () => {
    const rng = createRng(1);
    const p = params({
      qualities: ['maj', 'dim7'],
      maxInversion: 3,
      maxRootAccidental: 0,
      clefs: ['treble', 'bass'],
    });
    const inversions = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const { data } = gen.generate(rng, p, 'read');
      expect(['maj', 'dim7']).toContain(data.chord.quality);
      expect(data.chord.root.accidental).toBe(0);
      expect(data.chord.inversion).toBeLessThanOrEqual(isSeventhChord(data.chord.quality) ? 3 : 2);
      inversions.add(data.chord.inversion);
      expect(data.chord.tones.every((t) => Math.abs(t.accidental) <= 2)).toBe(true);
      expect(data.voicing.every((n) => Math.abs(staffPosition(n, data.clef)) <= 7)).toBe(true);
      expect(pitchToMidi(data.voicing[0] as never)).toBe(
        Math.min(...data.voicing.map(pitchToMidi)),
      );
    }
    expect(inversions.size).toBe(4);
  });

  it('builds each mode', () => {
    const rng = createRng(2);
    const p = params({ qualities: ['maj', 'min'] });
    const read = gen.generate(rng, p, 'read');
    expect(read.prompt.text).toBe('What quality is this chord?');
    expect(read.input).toEqual({
      kind: 'choice',
      options: [
        { id: 'maj', label: 'major' },
        { id: 'min', label: 'minor' },
      ],
    });
    const hear = gen.generate(rng, p, 'hear');
    // Together, note by note, together again.
    expect(hear.prompt.audio).toHaveLength(hear.data.voicing.length + 2);
    const write = gen.generate(rng, p, 'write');
    expect(write.prompt.text).toMatch(/^Write an? \S+ (major|minor) triad \(treble clef\)\.$/);
    expect(write.input).toMatchObject({ kind: 'staff', maxColumns: 1, maxNotesPerColumn: 4 });
    expect(gen.generate(rng, p, 'play').input).toEqual({ kind: 'notes', count: 3 });
    const sym = gen.generate(
      rng,
      params({ qualities: ['maj', 'min', 'dim'], ask: 'symbol', maxInversion: 2 }),
      'read',
    );
    const ids = sym.input.kind === 'choice' ? sym.input.options.map((o) => o.id) : [];
    expect(ids).toContain(sym.data.chord.symbol);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(6);
    expect(
      gen.generate(rng, params({ qualities: ['maj'], ask: 'symbol' }), 'play').prompt.text,
    ).toMatch(/^Play \S+\.$/);
    // Hear can't ask for a symbol: it asks for the quality.
    expect(
      gen.generate(rng, params({ qualities: ['maj', 'min'], ask: 'symbol' }), 'hear').data.ask,
    ).toBe('quality');
    const inv = gen.generate(
      rng,
      params({ qualities: ['dom7'], ask: 'inversion', maxInversion: 3 }),
      'hear',
    );
    expect(inv.prompt.text).toBe('Which inversion do you hear? Listen to the bass.');
    expect(inv.input.kind === 'choice' && inv.input.options.map((o) => o.label)).toEqual([
      'root position',
      '1st inversion',
      '2nd inversion',
      '3rd inversion',
    ]);
  });

  it('solves every mode and ask', () => {
    const rng = createRng(3);
    for (const ask of ['quality', 'inversion', 'symbol'] as const) {
      for (const mode of gen.modes) {
        for (let i = 0; i < 15; i++) {
          const question = gen.generate(
            rng,
            params({
              qualities: ['maj', 'min', 'dim', 'aug', 'dom7', 'hdim7'],
              ask,
              maxInversion: 3,
            }),
            mode,
          );
          expect(check(question, gen.solve(question)).correct).toBe(true);
        }
      }
    }
  });

  it('never builds a chord with triple accidentals', () => {
    const rng = createRng(4);
    for (let i = 0; i < 300; i++) {
      const { data } = gen.generate(rng, params({ qualities: ['aug', 'dim7'] }), 'read');
      expect(
        chordTones(data.chord.root, data.chord.quality).every((t) => Math.abs(t.accidental) <= 2),
      ).toBe(true);
    }
  });
});

describe('checking chord answers', () => {
  it('quality: explains the stacked thirds, and how to find them in an inversion', () => {
    expect(check(q('read', 'F#m'), { kind: 'choice', id: 'min' }).feedback.message).toBe(
      'Yes: minor. F♯–A–C♯ is a minor triad: minor 3rd + major 3rd.',
    );
    const wrong = check(q('read', 'Bb/D'), { kind: 'choice', id: 'min' });
    expect(wrong.feedback.message).toBe(
      "It's major, not minor. B♭–D–F is a major triad: major 3rd + minor 3rd. Stack it in thirds first: B♭–D–F.",
    );
    expect(wrong.confusion).toEqual({ topic: 'chordQuality', expected: 'major', given: 'minor' });
  });

  it('inversion: names the bass and its chord member', () => {
    const question = q('read', 'G7/F', 'inversion');
    expect(check(question, { kind: 'choice', id: '3' }).feedback.message).toBe(
      'Yes: 3rd inversion. The bass is F, the 7th of G–B–D–F: third inversion (7th in the bass).',
    );
    const wrong = check(question, { kind: 'choice', id: '1' });
    expect(wrong.feedback.message).toMatch(/^It's 3rd inversion, not 1st inversion\./);
    expect(wrong.confusion).toEqual({
      topic: 'inversion',
      expected: '3rd inversion',
      given: '1st inversion',
    });
  });

  it('symbol: explains what the symbol means', () => {
    const question = q('read', 'Eb/G', 'symbol');
    expect(check(question, { kind: 'choice', id: 'Eb/G' }).correct).toBe(false);
    expect(check(question, { kind: 'choice', id: 'E♭/G' }).feedback.message).toBe(
      'Yes: E♭/G is an E♭ major triad, first inversion (E♭ G B♭), G in the bass.',
    );
    const wrong = check(question, { kind: 'choice', id: 'E♭m/G♭' });
    expect(wrong.feedback.message).toMatch(/After the slash comes the bass note\.$/);
    expect(wrong.confusion?.topic).toBe('chordSymbol');
  });

  it('write and play: check notes, spelling and bass', () => {
    const question = q('write', 'Am/C');
    expect(
      check(question, { kind: 'staff', columns: [['C4', 'E4', 'A4'].map(parsePitch)] }).correct,
    ).toBe(true);
    expect(
      check(question, { kind: 'staff', columns: [['A3', 'C4', 'E4'].map(parsePitch)] }).feedback
        .message,
    ).toMatch(/^All the right notes, but A is in the bass/);
    expect(check(q('play', 'Am/C'), { kind: 'notes', midis: [48, 52, 57] }).correct).toBe(true);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => check(q('read', 'C'), { kind: 'steps', steps: [] })).toThrow();
  });
});
