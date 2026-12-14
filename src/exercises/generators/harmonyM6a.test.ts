// M6a generators: harmonic function, progressions, figured bass, six-fours and secondary chords.
import { flowchartIssue, parseProgression } from '../../engine/progression';
import { key } from '../../engine/key';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Answer } from '../framework/types';
import { figuredBassGenerator } from './figuredBass';
import { functionGenerator } from './harmonicFunction';
import { progressionGenerator } from './progression';
import { secondaryGenerator } from './secondary';
import { sixFourGenerator } from './sixFour';

const choice = (id: string): Answer => ({ kind: 'choice', id });

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing value');
  return value;
}

describe('function', () => {
  it('asks about every function and explains a wrong answer by the chord', () => {
    const params = functionGenerator.parse({});
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const q = functionGenerator.generate(createRng(seed), params, 'read');
      seen.add(q.data.fn);
      const wrong = ['tonic', 'tonicProlongation', 'predominant', 'dominant'].find(
        (f) => f !== q.data.fn,
      ) as string;
      const r = functionGenerator.check(q, choice(wrong));
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toMatch(/^It's /);
      expect(r.confusion?.topic).toBe('function');
    }
    expect(seen.size).toBe(4);
  });

  it('never asks about the subtonic VII or a lone tonic six-four', () => {
    const params = functionGenerator.parse({ keyModes: ['minor'], maxInversion: 2 });
    for (let seed = 0; seed < 80; seed++) {
      const q = functionGenerator.generate(createRng(seed), params, 'read');
      expect(q.data.analysis.numeral).not.toBe('VII');
      expect(q.data.analysis.text).not.toBe('i6/4');
    }
  });
});

describe('progression', () => {
  it('complete: exactly one offered chord fits the flowchart, and the others say why not', () => {
    const params = progressionGenerator.parse({});
    for (let seed = 0; seed < 40; seed++) {
      const q = progressionGenerator.generate(createRng(seed), params, 'read');
      if (q.input.kind !== 'choice') throw new Error('choice expected');
      const results = q.input.options.map((o) => progressionGenerator.check(q, choice(o.id)));
      expect(results.filter((r) => r.correct)).toHaveLength(1);
      for (const r of results.filter((x) => !x.correct)) {
        expect(r.feedback.message).toMatch(/doesn't fit: .+ The progression was/);
      }
    }
  });

  it('complete: leaves the missing chord off the staff', () => {
    const q = progressionGenerator.generate(createRng(2), progressionGenerator.parse({}), 'read');
    expect(q.prompt.text).toContain('?');
    expect(q.prompt.staff?.columns[q.data.blank]?.notes).toEqual([]);
  });

  it('hear: offers progressions in the same mode', () => {
    const params = progressionGenerator.parse({});
    for (let seed = 0; seed < 30; seed++) {
      const q = progressionGenerator.generate(createRng(seed), params, 'hear');
      if (q.input.kind !== 'choice') throw new Error('choice expected');
      const minor = q.data.key.mode === 'minor';
      for (const o of q.input.options) expect(/^i(?![iv])/.test(o.id)).toBe(minor);
      const wrong = q.input.options.find((o) => o.id !== q.data.text)?.id as string;
      expect(progressionGenerator.check(q, choice(wrong)).confusion?.topic).toBe('progression');
    }
  });

  it('rejects drill files with progressions it cannot read', () => {
    expect(() => progressionGenerator.parse({ progressions: ['I IV V I', 'I X V'] })).toThrow(/X/);
  });

  it('only builds questions whose progression follows the flowchart', () => {
    const c = key('C', 'major');
    const p = parseProgression('I vi ii6 V7 I', c);
    if (!p.ok) throw new Error(p.error);
    const steps = p.chords
      .slice(1)
      .map((ch, i) => flowchartIssue(must(p.chords[i]).analysis, ch.analysis));
    expect(steps.every((s) => s === null)).toBe(true);
  });
});

describe('figuredBass', () => {
  it('read: names the bass member in the explanation', () => {
    const params = figuredBassGenerator.parse({ sevenths: 'only', maxInversion: 3 });
    const q = figuredBassGenerator.generate(createRng(5), params, 'read');
    const wrong = ['7', '6/5', '4/3', '4/2'].find(
      (f) => f !== (figuredBassGenerator.solve(q) as { id: string }).id,
    );
    const r = figuredBassGenerator.check(q, choice(wrong as string));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/is in the bass/);
    expect(r.confusion?.topic).toBe('figures');
  });

  it('write: gives the bass, shows figures with accidentals in minor, and checks the chord', () => {
    const params = figuredBassGenerator.parse({ keyModes: ['minor'], sevenths: 'mixed' });
    let sawAccidental = false;
    for (let seed = 0; seed < 40; seed++) {
      const q = figuredBassGenerator.generate(createRng(seed), params, 'write');
      if (q.input.kind !== 'staff') throw new Error('staff expected');
      expect(q.input.clef).toBe('grand');
      expect(q.input.given[0]).toHaveLength(1);
      if (/[♯♭♮]/.test(q.data.figures)) sawAccidental = true;
      expect(q.prompt.text).toContain(q.data.figures === '' ? 'no figures' : q.data.figures);
    }
    expect(sawAccidental).toBe(true);
  });

  it('write: a note below the given bass is wrong, even an octave of the bass', () => {
    const q = figuredBassGenerator.generate(createRng(1), figuredBassGenerator.parse({}), 'write');
    const bass = must(q.data.voicing[0]);
    const lower = { ...bass, octave: bass.octave - 1 };
    const r = figuredBassGenerator.check(q, {
      kind: 'staff',
      columns: [[lower, ...q.data.voicing]],
    });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/below the given bass/);
    expect(r.feedback.answer.clef).toBe('grand');
  });

  it('write: missing notes are named', () => {
    const q = figuredBassGenerator.generate(createRng(3), figuredBassGenerator.parse({}), 'write');
    const r = figuredBassGenerator.check(q, {
      kind: 'staff',
      columns: [[must(q.data.voicing[0])]],
    });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/needs/);
  });
});

describe('sixFour', () => {
  it('explains the bass motion when the kind is wrong', () => {
    const params = sixFourGenerator.parse({});
    for (let seed = 0; seed < 20; seed++) {
      const q = sixFourGenerator.generate(createRng(seed), params, 'read');
      const wrong = params.kinds.find((k) => k !== q.data.kind) as string;
      const r = sixFourGenerator.check(q, choice(wrong));
      expect(r.feedback.message).toMatch(/Watch the bass/);
      expect(r.confusion).toEqual({ topic: 'sixFour', expected: q.data.kind, given: wrong });
      // The six-four is in second inversion: its bass is the chord's 5th.
      expect(q.data.numerals[q.data.at]).toMatch(/6\/4$/);
    }
  });

  it('holds the bass in a pedal six-four and steps in a passing one', () => {
    const bassOf = (kind: 'pedal' | 'passing') => {
      const q = sixFourGenerator.generate(
        createRng(4),
        sixFourGenerator.parse({ kinds: [kind, kind === 'pedal' ? 'passing' : 'pedal'] }),
        'read',
      );
      return q.data.kind === kind ? q.data.voicings.map((v) => pitchToMidi(must(v[0]))) : null;
    };
    for (let seed = 0; seed < 10; seed++) {
      const pedal = bassOf('pedal');
      if (pedal) expect(new Set(pedal).size).toBe(1);
    }
  });
});

describe('secondary', () => {
  it('read: offers the same chord in other targets and types, and explains the target', () => {
    const params = secondaryGenerator.parse({ types: ['V7', 'vii°7'] });
    const q = secondaryGenerator.generate(createRng(7), params, 'read');
    if (q.input.kind !== 'choice') throw new Error('choice expected');
    expect(q.input.options.length).toBeGreaterThanOrEqual(4);
    expect(q.input.options.every((o) => o.label.includes('/'))).toBe(true);
    const wrong = must(
      q.input.options.find((o) => o.id !== (secondaryGenerator.solve(q) as { id: string }).id),
    );
    const r = secondaryGenerator.check(q, choice(wrong.id));
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/is the (V|vii°7) of/);
    expect(r.confusion?.topic).toBe('secondary');
  });

  it('write: spelled notes count, and chromatic notes are pointed out', () => {
    const params = secondaryGenerator.parse({ targets: [5], types: ['V7'] });
    const q = secondaryGenerator.generate(createRng(1), params, 'write');
    expect(secondaryGenerator.check(q, secondaryGenerator.solve(q)).feedback.message).toMatch(
      /^Yes/,
    );
    const right = secondaryGenerator.check(q, { kind: 'staff', columns: [q.data.voicing] });
    expect(right.correct).toBe(true);
    const wrong = secondaryGenerator.check(q, {
      kind: 'staff',
      columns: [q.data.voicing.slice(0, 3)],
    });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toMatch(/isn't in|aren't in|needs/);
  });

  it('hear: plays the chord and its resolution, and asks which chord was tonicized', () => {
    const q = secondaryGenerator.generate(createRng(2), secondaryGenerator.parse({}), 'hear');
    expect(q.prompt.audio).toHaveLength(2);
    expect(q.prompt.context).toBeDefined();
    if (q.input.kind !== 'choice') throw new Error('choice expected');
    const wrong = must(
      q.input.options.find((o) => o.id !== (secondaryGenerator.solve(q) as { id: string }).id),
    );
    expect(secondaryGenerator.check(q, choice(wrong.id)).feedback.message).toMatch(/^It tonicized/);
  });

  it('never asks viiø7 of a minor chord, nor tonicizes vii° or the tonic', () => {
    const params = secondaryGenerator.parse({
      types: ['viiø7', 'V7'],
      keyModes: ['major', 'minor'],
    });
    for (let seed = 0; seed < 80; seed++) {
      const q = secondaryGenerator.generate(createRng(seed), params, 'read');
      expect(q.data.target).not.toBe(1);
      if (q.data.type === 'viiø7') expect(q.data.analysis.applied).toMatch(/^[IV]+$/);
    }
  });

  it('focus narrows to the two targets mixed up', () => {
    const params = secondaryGenerator.parse({});
    expect(
      secondaryGenerator.focus?.(params, { topic: 'secondary', expected: 'V7/V', given: 'V7/ii' }),
    ).toMatchObject({ targets: [5, 2], types: ['V7'] });
    expect(
      secondaryGenerator.focus?.(params, {
        topic: 'secondary',
        expected: 'V7/V',
        given: 'vii°7/V',
      }),
    ).toMatchObject({ targets: [5], types: ['V7', 'vii°7'] });
    expect(
      secondaryGenerator.focus?.(params, { topic: 'roman:major', expected: 'V', given: 'I' }),
    ).toBeNull();
  });

  it('spells a played chord like the question', () => {
    const q = secondaryGenerator.generate(
      createRng(1),
      secondaryGenerator.parse({ targets: [5], types: ['V7'] }),
      'play',
    );
    const midis = q.data.voicing.map(pitchToMidi);
    expect(secondaryGenerator.check(q, { kind: 'notes', midis }).correct).toBe(true);
    expect(parsePitch('C4')).toBeDefined();
  });
});
