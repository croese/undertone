import { describe, expect, it } from 'vitest';
import { FORM_PIECES, formPiece, namedWork } from '../content/forms';
import {
  classifyLargeForm,
  classifySmallForm,
  continuity,
  followsBinaryPrinciple,
  isRounded,
  letterScheme,
} from '../engine/form';
import { C_MAJOR, key } from '../engine/key';
import { pitchToMidi } from '../engine/pitch';
import {
  buildForm,
  formLines,
  formPlan,
  formProblems,
  formSections,
  formSound,
  formTimeline,
  keyAt,
  largeGroups,
  largeSections,
  parseForm,
  playOrder,
  sectionsText,
  workBars,
  workTimeline,
} from './forms';

const KEYS = ['C', 'G', 'F', 'D', 'B♭', 'E♭', 'A'].map((t) =>
  t === 'C' ? C_MAJOR : key(t, 'major'),
);
const built = (id: string, k = C_MAJOR) => buildForm(formPiece(id)?.text ?? '', k);

describe('parseForm', () => {
  it('reads sections, names, repeats and keys', () => {
    const [a, b] = parseForm(
      'A=Minuet:: step-down/hc-plain step-down/pac-passing@V | B: long-short@V/hc-third@I',
    );
    expect(a).toMatchObject({ theme: 'A', name: 'Minuet', repeated: true });
    expect(a?.phrases[1]).toEqual({
      opening: 'step-down',
      ending: 'pac-passing',
      from: 'I',
      to: 'V',
    });
    expect(b).toMatchObject({ theme: 'B', name: 'B', repeated: false });
    expect(b?.phrases[0]).toEqual({
      opening: 'long-short',
      ending: 'hc-third',
      from: 'V',
      to: 'I',
    });
  });

  it('refuses a key that isn’t a degree', () => {
    expect(() => parseForm('A: step-down@VII/hc-plain')).toThrow(/Not a key degree/);
  });
});

describe('keyAt', () => {
  it('names the closely related keys of a major key', () => {
    const g = key('G', 'major');
    expect(keyAt(g, 'V')).toMatchObject({ tonic: { letter: 'D', accidental: 0 }, mode: 'major' });
    expect(keyAt(g, 'vi')).toMatchObject({ tonic: { letter: 'E', accidental: 0 }, mode: 'minor' });
    expect(keyAt(key('F', 'major'), 'IV')).toMatchObject({
      tonic: { letter: 'B', accidental: -1 },
    });
  });
});

describe('the example pieces (content/forms.ts)', () => {
  it.each(FORM_PIECES.map((p) => p.id))(
    '%s has no part-writing or range problems in any key',
    (id) => {
      for (const k of KEYS) expect(formProblems(built(id, k))).toEqual([]);
    },
  );

  it('the small forms are what their names say', () => {
    const form = (id: string) => classifySmallForm(formSections(built(id)));
    expect(form('sectional-binary')).toBe('simpleBinary');
    expect(continuity(formSections(built('sectional-binary')))).toBe('sectional');
    expect(form('continuous-binary')).toBe('simpleBinary');
    expect(continuity(formSections(built('continuous-binary')))).toBe('continuous');
    expect(followsBinaryPrinciple(formSections(built('continuous-binary')))).toBe(false);
    expect(form('balanced-binary')).toBe('balancedBinary');
    expect(form('rounded-binary')).toBe('roundedBinary');
    expect(form('simple-binary')).toBe('simpleBinary');
    expect(followsBinaryPrinciple(formSections(built('simple-binary')))).toBe(true);
    expect(form('ternary')).toBe('ternary');
    // The short middle: the opening returns after one phrase, so it's rounded binary, not ternary (§24.8).
    expect(form('short-middle')).toBe('roundedBinary');
  });

  it('the compound ternary is a rounded binary minuet, a trio, and the minuet again without repeats', () => {
    const p = built('compound-ternary');
    const s = formSections(p);
    expect(isRounded(s.slice(0, 2))).toBe(true);
    expect(s.slice(4).every((x) => !x.repeated)).toBe(true);
    expect(s.slice(4)).toEqual(s.slice(0, 2).map((x) => ({ ...x, repeated: false })));
    expect(s[2]?.phrases.every((x) => x.key === 'IV')).toBe(true);
  });

  it('the large forms are what their names say', () => {
    const form = (id: string) => classifyLargeForm(largeSections(built(id)));
    expect(form('sonata')).toBe('sonata');
    expect(form('monothematic')).toBe('sonata');
    expect(form('sonatina')).toBe('sonatina');
    expect(form('five-part-rondo')).toBe('fivePartRondo');
    expect(form('seven-part-rondo')).toBe('sevenPartRondo');
    expect(form('sonata-rondo')).toBe('sonataRondo');
    expect(letterScheme(largeSections(built('sonata')))).toBe('A B Dev A B');
  });

  it('marks every large piece as large and no small one', () => {
    for (const p of FORM_PIECES)
      expect(!!p.large).toBe(classifyLargeForm(largeSections(buildForm(p.text, C_MAJOR))) !== null);
  });
});

describe('building', () => {
  it('keeps the melody in range and joins key changes without leaping past an octave', () => {
    const p = built('seven-part-rondo', key('A', 'major'));
    const ms = p.melody.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));
    expect(Math.min(...ms)).toBeGreaterThanOrEqual(57);
    expect(Math.max(...ms)).toBeLessThanOrEqual(84);
    ms.slice(1).forEach((m, i) => {
      expect(Math.abs(m - (ms[i] ?? m))).toBeLessThanOrEqual(12);
    });
  });

  it('puts a phrase in the relative minor in that key (lowered 3rd, raised leading tone over V)', () => {
    const p = buildForm('A: step-down@vi/hc-plain', C_MAJOR);
    const letters = p.melody.flatMap((n) =>
      n.pitch ? [`${n.pitch.letter}${String(n.pitch.accidental)}`] : [],
    );
    expect(letters).not.toContain('C1');
    expect(letters).toContain('G1'); // G♯ over E (V of A minor)
    expect(formProblems(p)).toEqual([]);
  });

  it('places sections and phrases one after another', () => {
    const p = built('rounded-binary');
    expect(p.sections.map((s) => s.start)).toEqual([0, 32]);
    expect(p.phrases.map((x) => x.start)).toEqual([0, 16, 32, 48]);
    expect(p.bass).toHaveLength(p.spans.length);
  });
});

describe('playing', () => {
  it('plays a repeated section twice', () => {
    const p = built('rounded-binary');
    expect(playOrder(p)).toEqual([
      { section: 0, repeat: false },
      { section: 0, repeat: true },
      { section: 1, repeat: false },
      { section: 1, repeat: true },
    ]);
    const notes = formSound(p, 0.5);
    const end = Math.max(...notes.map((n) => n.start + n.length));
    expect(end).toBeCloseTo(128 * 0.5, 0);
  });
});

describe('showing', () => {
  it('numbers phrases as played (or sections and repeats) until revealed', () => {
    const p = built('rounded-binary');
    const hidden = formTimeline(p, { reveal: false });
    expect(hidden.rows.map((r) => r.name)).toEqual(['Phrases']);
    expect(hidden.rows[0]?.spans.map((s) => s.label)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
    ]);
    // Ternary, played: the same eight phrases, so nothing gives the form away (PR 23 review).
    const ternary = formTimeline(built('ternary'), { reveal: false });
    expect(ternary.rows[0]?.spans.map((s) => [s.start, s.end])).toEqual(
      hidden.rows[0]?.spans.map((s) => [s.start, s.end]),
    );
    const sections = formTimeline(p, { reveal: false, numbered: 'sections' });
    expect(sections.rows[0]?.spans.map((s) => s.label)).toEqual(['1', '1 again', '2', '2 again']);
    const shown = formTimeline(p, { reveal: true });
    expect(shown.rows.map((r) => r.name)).toEqual(['Sections', 'Phrases', 'Keys']);
    // Each phrase with its cadence; keys short, as the book writes them, and in full for screen readers.
    expect(shown.rows[1]?.spans.map((s) => s.label)).toEqual([
      'a HC',
      'a′ PAC',
      'a HC',
      'a′ PAC',
      'b HC',
      'a′ PAC',
      'b HC',
      'a′ PAC',
    ]);
    expect(shown.rows[2]?.spans.map((s) => s.label)).toEqual(['C', 'G', 'C', 'G', 'C', 'G', 'C']);
    expect(shown.rows[2]?.spans[1]?.detail).toBe('G major (V)');
  });

  it('numbers a large form by its large sections, transitions included', () => {
    const p = built('sonata');
    expect(largeGroups(p).map((g) => g.theme)).toEqual(['A', 'B', 'Dev', 'A', 'B']);
    const hidden = formTimeline(p, { reveal: false, large: true });
    expect(hidden.rows[0]?.spans.map((s) => s.label)).toEqual(['1', '2', '3', '4', '5']);
    const shown = formTimeline(p, { reveal: true, large: true });
    expect(shown.rows.map((r) => r.name)).toEqual(['Sections', 'Form', 'Keys']);
    expect(shown.rows[1]?.spans.map((s) => s.label)).toEqual(['A', 'B', 'Dev', 'A', 'B']);
    expect(shown.rows[0]?.spans.map((s) => s.label)).toEqual([
      'Exposition',
      'Secondary theme',
      'Development',
      'Recapitulation',
      'Secondary theme',
    ]);
    expect(shown.rows[1]?.spans[0]?.detail).toBe('A: Exposition, then Transition, C major');
    // The development's keys in a few letters: e minor, then a minor (vi and ii of G).
    expect(
      formTimeline(built('sonata', key('G', 'major')), {
        reveal: true,
        large: true,
      }).rows[2]?.spans.map((s) => s.label),
    ).toEqual(['G', 'D', 'e', 'a', 'G']);
  });

  it('plans a large form by theme and key, without its name', () => {
    const plan = formPlan(built('five-part-rondo'));
    expect(plan.rows[0]?.spans.map((s) => s.label)).toEqual(['A', 'B', 'A', 'C', 'A']);
    expect(plan.rows[1]?.spans.map((s) => s.label)).toContain('a');
    expect(JSON.stringify(plan)).not.toMatch(/Refrain|Episode|rondo/i);
  });

  it('labels sections, repeats and keys on the staff', () => {
    const p = built('rounded-binary');
    const [melody, bass] = formLines(p, {
      sections: 'numbers',
      phraseLabels: 'numbers',
      numerals: true,
    });
    const above = JSON.stringify(melody);
    expect(above).toContain('‖: Section 1');
    expect(above).toContain(':‖');
    expect(JSON.stringify(bass)).toContain('G: ');
    expect(above).not.toMatch(/PAC|HC/);
  });

  it('takes some sections of a piece', () => {
    const text = formPiece('five-part-rondo')?.text ?? '';
    expect(parseForm(sectionsText(text, [0, 5])).map((s) => s.theme)).toEqual(['A', 'C']);
  });
});

describe('named works', () => {
  it('draws sections, themes and keys, a beat a bar, merging a key across spans', () => {
    const t = workTimeline(namedWork('mozart-k310-i')?.sections ?? []);
    expect(t.rows.map((r) => r.name)).toEqual(['Sections', 'Themes', 'Keys']);
    expect(t.length).toBe(133);
    expect(t.rows[0]?.spans[1]).toMatchObject({ start: 49, end: 79, label: 'Development' });
    expect(t.rows[2]?.spans.map((s) => s.label)).toEqual(['a', 'C (III)', 'C', 'a']);
    expect(t.rows[2]?.spans.at(-1)).toMatchObject({ start: 79, end: 133 });
    expect(workBars({ from: 20, to: 20 })).toBe('bar 20');
  });
});
