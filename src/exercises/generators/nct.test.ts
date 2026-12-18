import { NCT_KINDS, type NctKind, parseHarmony, prettyNumeral, readMelody } from '../../engine/nct';
import { parseKeyId } from '../../engine/key';
import { parseMelody } from '../../engine/melody';
import { parsePitch } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import { HEARABLE, type NctData, nctGenerator } from './nct';

const params = (kinds: NctKind[], extra: Record<string, unknown> = {}) =>
  nctGenerator.parse({ kinds, chordTones: false, ...extra });
const ask = (kinds: NctKind[], mode: 'read' | 'hear' | 'write', seed = 1) =>
  nctGenerator.generate(createRng(seed), params(kinds), mode);

/** What the analyser makes of the question's marked note. */
const readingOf = (d: NctData) => {
  const k = parseKeyId(d.key);
  const notes = parseMelody(d.part === 'melody' ? d.melody : d.bass);
  return readMelody(notes, parseHarmony(d.harmony, k), k)[d.target];
};

describe('non-chord tones in a melody: the drill', () => {
  it.each(NCT_KINDS.map((k) => [k]))(
    'builds %s figures that read as asked, and solves them',
    (kind) => {
      for (let seed = 1; seed <= 25; seed++) {
        const q = ask([kind], 'read', seed);
        expect(q.data.answer).toBe(kind);
        expect(readingOf(q.data)?.kind).toBe(kind);
        // Every other melody note is a chord tone (a double neighbor is two NCTs).
        const k = parseKeyId(q.data.key);
        const readings = readMelody(parseMelody(q.data.melody), parseHarmony(q.data.harmony, k), k);
        const nctCount = readings.filter((r) => r.kind !== 'chordTone').length;
        expect(nctCount).toBe(kind === 'doubleNeighbor' ? 2 : kind === 'pedal' ? 0 : 1);
        expect(nctGenerator.check(q, nctGenerator.solve(q)).correct).toBe(true);
      }
    },
  );

  it('read: marks the note, offers the tier’s kinds, labels every NCT in the feedback', () => {
    const q = ask(['passing', 'neighbor'], 'read', 3);
    expect(q.prompt.text).toMatch(/marked note \(in the melody, bar \d/);
    const lines = q.prompt.staff?.lines ?? [];
    expect(lines.map((l) => l.name)).toEqual(['Melody', 'Bass']);
    expect(lines[0]?.notes[q.data.target]?.mark).toBe('selected');
    // Roman numerals under the bass; no labels over the melody yet.
    expect(lines[1]?.notes.map((n) => n.below)).toEqual(
      q.data.harmony.split(' ').map((t) => prettyNumeral(t.replace('/h', ''))),
    );
    expect(lines[0]?.notes.some((n) => n.above)).toBe(false);
    expect(q.input).toMatchObject({
      kind: 'choice',
      options: [
        { id: 'passing', label: 'Passing tone' },
        { id: 'neighbor', label: 'Neighbour tone' },
      ],
    });
    const wrong = nctGenerator.check(q, {
      kind: 'choice',
      id: q.data.answer === 'passing' ? 'neighbor' : 'passing',
    });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toMatch(/reached by step/);
    expect(wrong.confusion?.topic).toBe('nct');
    expect(wrong.feedback.answer.lines?.[0]?.notes[q.data.target]?.above).toMatch(/^(PT|NT)$/);
  });

  it('read: sometimes asks about a chord tone next to the NCT', () => {
    const p = nctGenerator.parse({ kinds: ['passing'] });
    const answers = new Set<string>();
    for (let seed = 1; seed <= 40; seed++)
      answers.add(nctGenerator.generate(createRng(seed), p, 'read').data.answer);
    expect(answers).toEqual(new Set(['passing', 'chordTone']));
  });

  it('hear: plays, shows no staff, and only asks the types clear by ear', () => {
    const q = ask([...NCT_KINDS], 'hear');
    expect(q.prompt.staff).toBeUndefined();
    expect(q.prompt.timed?.notes.length).toBeGreaterThan(8);
    expect(q.input.kind === 'choice' && q.input.options.map((o) => o.id)).toEqual(
      NCT_KINDS.filter((k) => HEARABLE.includes(k)),
    );
  });

  it('write: leaves a gap, takes any note of the right shape, explains a wrong one', () => {
    const q = ask(['neighbor'], 'write', 5);
    expect(q.prompt.staff?.lines?.[0]?.notes[q.data.target]).toMatchObject({
      pitch: null,
      cursor: true,
    });
    const melody = parseMelody(q.data.melody);
    const main = melody[q.data.target - 1]?.pitch;
    if (!main) throw new Error('no main note');
    // Upper or lower: both are neighbors, when the other side isn't a chord tone.
    expect(nctGenerator.check(q, nctGenerator.solve(q)).correct).toBe(true);
    // The main note itself is a chord tone, not a neighbor.
    const same = nctGenerator.check(q, { kind: 'staff', columns: [[main]] });
    expect(same.correct).toBe(false);
    expect(same.feedback.message).toMatch(/That makes a chord tone/);
    expect(nctGenerator.check(q, { kind: 'staff', columns: [] }).feedback.message).toMatch(
      /Nothing was written/,
    );
  });

  it('write: a suspension is the held note', () => {
    const q = ask(['suspension'], 'write', 2);
    const melody = parseMelody(q.data.melody);
    const held = melody[q.data.target - 1]?.pitch;
    expect(held && nctGenerator.check(q, { kind: 'staff', columns: [[held]] }).correct).toBe(true);
    expect(nctGenerator.check(q, { kind: 'staff', columns: [[parsePitch('C2')]] }).correct).toBe(
      false,
    );
  });

  it('pedal points are held in the bass, which is marked', () => {
    const q = ask(['pedal'], 'read', 4);
    expect(q.data.part).toBe('bass');
    expect(q.prompt.staff?.lines?.[1]?.notes[q.data.target]?.mark).toBe('selected');
    expect(q.prompt.text).toMatch(/in the bass/);
  });
});
