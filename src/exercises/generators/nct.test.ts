import {
  harmonySound,
  NCT_KINDS,
  type NctKind,
  outerVoiceFaults,
  parseHarmony,
  prettyNumeral,
  readMelody,
  soundingAt,
} from '../../engine/nct';
import { durationTicks } from '../../engine/rhythm';
import { parseKeyId } from '../../engine/key';
import { type MelodyNote, parseMelody } from '../../engine/melody';
import { parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import { HEARABLE, type NctData, nctGenerator } from './nct';

/** The lowest melody note sounding during [start, end), as MIDI, or null. */
function lowestMelodyIn(melody: MelodyNote[], start: number, end: number): number | null {
  let at = 0;
  let low: number | null = null;
  for (const n of melody) {
    const to = at + durationTicks(n.duration);
    if (n.pitch && at < end && to > start) low = Math.min(low ?? 999, pitchToMidi(n.pitch));
    at = to;
  }
  return low;
}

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
        const r = readingOf(q.data);
        if (r?.kind === 'suspension') expect(['4–3', '7–6', '9–8']).toContain(r.figure);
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

  it('write: a note a diminished or augmented 2nd away is no NCT (B♭4–A♯4, B4–C♭5, F4–G♯4)', () => {
    const base = ask(['incompleteNeighbor'], 'write', 1);
    const cases: [NctData, string][] = [
      [
        {
          key: 'F-major',
          harmony: 'IV/h I/h V7/h I/h',
          melody: 'D5/q B♭4/8 G4/8 A4/q C5/q C5/q B♭4/q A4/h',
          bass: 'B♭2/h F2/h C3/h F2/h',
          target: 2,
          part: 'melody',
          answer: 'incompleteNeighbor',
        },
        'A♯4',
      ],
      [
        {
          key: 'C-major',
          harmony: 'I/h IV/h V/h I/h',
          melody: 'G4/q B4/8 D5/8 C5/q A4/q B4/q D5/q C5/h',
          bass: 'C3/h F2/h G2/h C3/h',
          target: 2,
          part: 'melody',
          answer: 'incompleteNeighbor',
        },
        'C♭5',
      ],
      [
        {
          key: 'A-minor',
          harmony: 'iv/h i/h V/h i/h',
          melody: 'D5/q F4/8 B4/8 A4/q C5/q B4/q G♯4/q A4/h',
          bass: 'D3/h A2/h E3/h A2/h',
          target: 2,
          part: 'melody',
          answer: 'incompleteNeighbor',
        },
        'G♯4',
      ],
    ];
    for (const [data, wrong] of cases) {
      const q = { ...base, data };
      expect(nctGenerator.check(q, nctGenerator.solve(q)).correct).toBe(true);
      const r = nctGenerator.check(q, { kind: 'staff', columns: [[parsePitch(wrong)]] });
      expect(r.correct).toBe(false);
      expect(r.feedback.message).toMatch(/That makes no NCT: .*an? (augmented|diminished) 2nd/);
    }
  });

  it('builds no parallel 5ths or octaves with the bass, no unresolved leading tone and no melodic 7th', () => {
    let count = 0;
    for (const mode of ['read', 'hear', 'write'] as const)
      for (let seed = 1; seed <= 340; seed++) {
        const q = nctGenerator.generate(createRng(seed), params([...NCT_KINDS]), mode);
        const k = parseKeyId(q.data.key);
        const spans = parseHarmony(q.data.harmony, k);
        const faults = outerVoiceFaults(
          parseMelody(q.data.melody),
          parseMelody(q.data.bass),
          spans,
          k,
        );
        expect(faults, `${q.data.key} ${q.data.harmony} | ${q.data.melody}`).toEqual([]);
        // The accompaniment stays between the bass (and C3) and the melody, with room for at least two notes.
        const melody = parseMelody(q.data.melody);
        const bass = parseMelody(q.data.bass);
        harmonySound(spans, 1, { bass, melody, key: k }).forEach((chord, i) => {
          const span = spans[i];
          if (!span) throw new Error('no span');
          const low = soundingAt(bass, span.start);
          const top = lowestMelodyIn(melody, span.start, span.end);
          expect(chord.midis.length, `${q.data.melody} | ${q.data.bass}`).toBeGreaterThanOrEqual(2);
          if (low) expect(pitchToMidi(low), q.data.bass).toBeGreaterThanOrEqual(36);
          const prevBass = i > 0 ? soundingAt(bass, spans[i - 1]?.start ?? 0) : null;
          if (low && prevBass)
            expect(
              Math.abs(pitchToMidi(low) - pitchToMidi(prevBass)),
              q.data.bass,
            ).toBeLessThanOrEqual(12);
          for (const m of chord.midis) {
            expect(m).toBeGreaterThanOrEqual(48);
            if (low) expect(m).toBeGreaterThan(pitchToMidi(low));
            if (top !== null) expect(m, `${q.data.melody} chord ${String(i)}`).toBeLessThan(top);
          }
        });
        count++;
      }
    expect(count).toBeGreaterThanOrEqual(1000);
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
