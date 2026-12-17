import {
  checkCounterpoint,
  counterpointErrors,
  counterpointSound,
  cpCandidates,
  cpClefs,
  cpStaffLines,
  type CpExercise,
  type CpRuleId,
  cpRhythm,
  leadingTone,
  modeKey,
  slotCount,
  solveCounterpoint,
  spellInMode,
  type Species,
} from './counterpoint';
import { formatKey } from './key';
import { formatPitch, formatPitchName, parsePitch, parsePitchName, type Pitch } from './pitch';

const ps = (text: string) => text.split(' ').map(parsePitch);
// A few of the cantus firmi from src/content/cantusFirmi.ts (exercises/cantusFirmi.test.ts solves them all).
const CF: Record<string, [string, string, CpExercise['mode']['mode']]> = {
  'fux-d': ['D4 F4 E4 D4 G4 F4 A4 G4 F4 E4 D4', 'D', 'dorian'],
  'fux-c': ['C4 E4 F4 G4 E4 A4 G4 E4 F4 E4 D4 C4', 'C', 'ionian'],
  'fux-a': ['A3 C4 B3 D4 C4 E4 F4 E4 D4 C4 B3 A3', 'A', 'aeolian'],
  'fux-g': ['G3 C4 B3 G3 C4 E4 D4 G4 E4 C4 D4 B3 A3 G3', 'G', 'mixolydian'],
  'd-minor': ['D4 E4 F4 D4 G4 F4 B♭4 A4 F4 E4 D4', 'D', 'minor'],
  'fux-f': ['F3 G3 A3 F3 D3 E3 F3 C4 A3 F3 G3 F3', 'F', 'lydian'],
  'c-major': ['C4 E4 D4 F4 E4 A4 G4 E4 D4 C4', 'C', 'major'],
  'e-minor': ['E4 G4 F♯4 A4 G4 B4 A4 F♯4 E4', 'E', 'minor'],
  'g-minor': ['G3 B♭3 A3 C4 B♭3 D4 E♭4 D4 B♭3 A3 G3', 'G', 'minor'],
};
const ex = (id: string, species: Species, cfAbove = false): CpExercise => {
  const c = CF[id];
  if (!c) throw new Error(id);
  return { cf: ps(c[0]), mode: { final: parsePitchName(c[1]), mode: c[2] }, species, cfAbove };
};
/** A small seeded generator (mulberry32), so the solver's lines are repeatable. */
const seeded = (seed: number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const rules = (e: CpExercise, line: readonly (Pitch | null)[]) =>
  [...new Set(checkCounterpoint(e, line).map((v) => v.rule))].sort();
const solve = (e: CpExercise, seed = 1) => {
  const line = solveCounterpoint(e, seeded(seed));
  if (!line) throw new Error('no solution');
  return line;
};

describe('the fixed rhythm of each species', () => {
  it('counts the notes to write', () => {
    expect([1, 2, 3, 4].map((s) => slotCount(s as Species, 11))).toEqual([11, 21, 41, 11]);
  });

  it('starts fourth species with a half rest and ties each bar into the next, but not into the last', () => {
    const r = cpRhythm(4, 4);
    expect(r.map((e) => [e.bar, e.beat, e.slot, e.source, e.tie])).toEqual([
      [0, 0, null, null, false],
      [0, 2, 0, 0, true],
      [1, 0, null, 0, false],
      [1, 2, 1, 1, true],
      [2, 0, null, 1, false],
      [2, 2, 2, 2, false],
      [3, 0, 3, 3, false],
    ]);
  });
});

describe('modes', () => {
  it('raises the leading tone where the mode has a whole step below the final, but not in phrygian', () => {
    const lt = (final: string, mode: CpExercise['mode']['mode']) =>
      formatPitchName(leadingTone({ final: parsePitchName(final), mode }));
    expect([
      lt('D', 'dorian'),
      lt('E', 'phrygian'),
      lt('F', 'lydian'),
      lt('G', 'mixolydian'),
      lt('A', 'aeolian'),
      lt('C', 'ionian'),
      lt('G', 'minor'),
    ]).toEqual(['C♯', 'D', 'E', 'F♯', 'G♯', 'B', 'F♯']);
  });

  it('uses the parent major key signature', () => {
    const k = (final: string, mode: CpExercise['mode']['mode']) =>
      formatKey(modeKey({ final: parsePitchName(final), mode }));
    expect([k('D', 'dorian'), k('G', 'mixolydian'), k('E', 'phrygian'), k('G', 'dorian')]).toEqual([
      'C major',
      'C major',
      'C major',
      'F major',
    ]);
    expect(k('A', 'aeolian')).toBe('a minor');
  });
});

describe('first species (book §30.2)', () => {
  const d = ex('fux-d', 1);
  // D dorian, the counterpoint above: P1 M3 m3 P5 M3 M3 m3 P5 M3 M6 P8, the cadence C♯–D.
  const good = ps('D4 A4 G4 A4 B4 A4 C5 D5 A4 C♯5 D5');
  const swap = (k: number, p: string) => good.map((x, i) => (i === k ? parsePitch(p) : x));

  it('accepts a correct counterpoint', () => {
    expect(checkCounterpoint(d, good)).toEqual([]);
  });

  it('finds each broken rule', () => {
    expect(rules(d, swap(1, 'G4'))).toContain('cpDissonance'); // a 2nd against F4
    expect(rules(d, swap(2, 'B4'))).toContain('cpParallel'); // B4/E4 to A4/D4: 5ths
    expect(rules(d, swap(2, 'E4'))).toContain('cpDirect'); // A4–E4 with F4–E4: into a unison
    expect(rules(d, swap(0, 'A4'))).toContain('cpStart');
    expect(rules(d, swap(10, 'A4'))).toContain('cpEnd');
    expect(rules(d, swap(9, 'C5'))).toContain('cpCadence'); // C natural: no leading tone
    expect(rules(d, swap(6, 'C♯5'))).toEqual(['cpForeign']); // the raised 7th belongs to the cadence
    expect(rules(d, swap(1, 'D4'))).toContain('cpRepeated');
  });

  it('allows a raised leading tone anywhere in minor, as long as it rises', () => {
    const e = ex('e-minor', 1);
    const line = solve(e);
    expect(counterpointErrors(checkCounterpoint(e, line))).toEqual([]);
    const withSharp = checkCounterpoint(
      e,
      line.map((p, i) => (i === 2 ? parsePitch('D♯5') : p)),
    );
    expect(
      withSharp.filter((v) => v.rule === 'cpForeign' && /belongs to the cadence/.test(v.message)),
    ).toEqual([]);
  });

  it('counts runs of 3rds and the leaps', () => {
    // C major original (C4 E4 D4 F4 E4 A4 G4 E4 D4 C4): four 3rds in a row above it.
    const c = ex('c-major', 1);
    const run = ps('C5 G4 F4 A4 G4 C5 B4 C5 B4 C5');
    expect(rules(c, run)).toContain('cpImperfectRun');
    // A major 6th up, and a 7th, aren't allowed leaps.
    const leap = ps('C5 G4 F4 D5 C5');
    expect(rules(c, [...leap, null, null, null, null, null])).toContain('cpLeap');
  });

  it('finds an outlined tritone between turning points', () => {
    // F4 up to B4, then down: F–B is the span between two turning points.
    const c = ex('c-major', 1);
    const line = [...ps('C5 G4 F4 A4 B4 G4'), null, null, null, null];
    expect(rules(c, line)).toContain('cpTritoneOutline');
  });
});

describe('second species (book §30.3)', () => {
  const e = ex('fux-d', 2);
  const dorian = e.mode;
  const good = solve(e);

  it('accepts the solver’s line, with weak-beat passing tones', () => {
    expect(checkCounterpoint(e, good)).toEqual([]);
  });

  it('wants a weak-beat dissonance to pass by step', () => {
    // Over D4 | F4: D5 E5 | F5 — E5 is a passing 9th. Leaping into the same dissonance isn't.
    const c: CpExercise = { cf: ps('D4 F4 E4 D4'), mode: dorian, species: 2, cfAbove: false };
    const pass = [...ps('D5 E5 F5'), null, null, null, null];
    expect(rules(c, pass)).not.toContain('cpWeakDissonance');
    const leapt = [...ps('D5 E5 A5'), null, null, null, null];
    expect(rules(c, leapt)).toContain('cpWeakDissonance');
  });

  it('wants 6̂–7̂ in the bar before the last above the c.f.', () => {
    const last = good.length - 1;
    const line = good.map((p, i) => (i === last - 2 ? parsePitch('F5') : p));
    expect(rules(e, line)).toContain('cpCadence');
  });

  it('finds octaves on successive downbeats', () => {
    const c: CpExercise = { cf: ps('D4 E4 F4 E4 D4'), mode: dorian, species: 2, cfAbove: false };
    // D5 (8ve) C5 | E5 (8ve): the half note between is only a step.
    expect(rules(c, [...ps('D5 C5 E5'), null, null, null, null, null, null])).toContain(
      'cpDownbeatParallels',
    );
  });
});

describe('third species (book §30.4)', () => {
  it('accepts the cambiata', () => {
    const c: CpExercise = {
      cf: ps('C4 D4 C4'),
      mode: { final: parsePitchName('C'), mode: 'major' },
      species: 3,
      cfAbove: false,
    };
    // Over D4: D5 (8ve), C5 (a 7th, down a step), A4 (a 5th, down a 3rd), B4 (a 6th, back up).
    const line = ps('C5 B4 A4 C5 D5 C5 A4 B4 C5');
    expect(checkCounterpoint(c, line).filter((v) => v.rule === 'cpWeakDissonance')).toEqual([]);
    // Leaping into the dissonance instead: D5 to C5 becomes F5 to C5.
    const leapt = line.map((p, i) => (i === 4 ? parsePitch('F5') : p));
    expect(rules(c, leapt)).toContain('cpWeakDissonance');
  });

  it('accepts a dissonant neighbour tone, but not in second species', () => {
    // Lesson 30.6, bar 7: C5–B4–C5 over the A4 of Fux's D dorian c.f. (B4 a dissonant 9th), then D5 passing on
    // to E5 over G4.
    const c: CpExercise = {
      cf: ps('A4 G4 A4'),
      mode: ex('fux-d', 3).mode,
      species: 3,
      cfAbove: false,
    };
    const line = [...ps('C5 B4 C5 D5 E5'), null, null, null, null];
    expect(rules(c, line)).not.toContain('cpWeakDissonance');
    // Leaving the neighbour by leap instead.
    const leapt = [...ps('C5 B4 D5 C5 E5'), null, null, null, null];
    expect(rules(c, leapt)).toContain('cpWeakDissonance');
    // Second species allows passing tones only.
    expect(rules({ ...c, species: 2 }, [...ps('C5 B4 C5'), null, null])).toContain(
      'cpWeakDissonance',
    );
  });

  it('wants 4̂–5̂–6̂–7̂ or the cambiata in the bar before the last', () => {
    const e = ex('fux-a', 3);
    const good = solve(e);
    expect(checkCounterpoint(e, good)).toEqual([]);
  });

  describe('below the c.f.: 7̂–5̂–6̂–7̂ with the raised leading tone', () => {
    const name = (p: Pitch | null | undefined) => (p ? formatPitchName(p) : '');
    it.each(['fux-d', 'fux-g', 'fux-a', 'd-minor', 'e-minor', 'g-minor'])('%s', (id) => {
      const e = ex(id, 3, true);
      const lt = formatPitchName(leadingTone(e.mode));
      const natural7 = lt.slice(0, 1);
      const penult = 4 * (e.cf.length - 2);
      for (const seed of [1, 2, 3, 4, 5]) {
        const line = solve(e, seed);
        expect(checkCounterpoint(e, line)).toEqual([]);
        // The raised 7th on the first quarter and the last; the natural 7th nowhere in the bar.
        const bar = line.slice(penult, penult + 4).map(name);
        expect(bar[0]).toBe(lt);
        expect(bar[3]).toBe(lt);
        expect(bar).not.toContain(natural7);
      }
      // ♯7̂ on the first quarter, coming back on the last, is no longer "should rise to the final"; leaving it
      // for good still is.
      const line = solve(e);
      expect(rules(e, line)).not.toContain('cpForeign');
      const waiting = line.map((p, i) => (i === penult + 3 ? null : p));
      expect(rules(e, waiting)).not.toContain('cpForeign');
      const away = line.map((p, i) => (i === penult + 3 ? (line[penult + 1] as Pitch) : p));
      expect(
        checkCounterpoint(e, away).some((v) => v.rule === 'cpForeign' && v.slots[0] === penult),
      ).toBe(true);
    });

    it('flags ♮6̂–♯7̂ in aeolian and minor, and says to raise the 6th', () => {
      for (const id of ['fux-a', 'g-minor']) {
        const e = ex(id, 3, true);
        const penult = 4 * (e.cf.length - 2);
        const line = solve(e);
        const sixth = line[penult + 2] as Pitch;
        const lowered = line.map((p, i) =>
          i === penult + 2 ? { ...sixth, accidental: sixth.accidental - 1 } : p,
        );
        const leap = checkCounterpoint(e, lowered).find((v) => v.rule === 'cpLeap');
        expect(leap?.message).toMatch(/raise the 6th too/);
      }
    });
  });
});

describe('fourth species (book §30.5)', () => {
  const e = ex('fux-d', 4);
  const good = solve(e);

  it('accepts suspensions that resolve down by step, and ends 7–6–8', () => {
    expect(checkCounterpoint(e, good)).toEqual([]);
  });

  it('rejects a 9–8 suspension and an unresolved one', () => {
    // C4 D4 E4 C4: the tied note sounds over D4 in bar 2.
    const c: CpExercise = {
      cf: ps('C4 D4 E4 C4'),
      mode: { final: parsePitchName('C'), mode: 'major' },
      species: 4,
      cfAbove: false,
    };
    // E5 tied over D4 is a 9th; falling to D5 makes 9–8.
    expect(rules(c, [parsePitch('E5'), parsePitch('D5'), null, null])).toContain('cpSuspension');
    // C5 tied over D4 is a 7th; 7–6 is fine, but leaping away from it isn't.
    expect(rules(c, [parsePitch('C5'), parsePitch('B4'), null, null])).not.toContain(
      'cpSuspension',
    );
    expect(rules(c, [parsePitch('C5'), parsePitch('E5'), null, null])).toContain('cpSuspension');
  });
});

describe('the solver', () => {
  it('stays within its range', () => {
    const e = ex('fux-f', 3, true);
    const allowed = new Set(
      cpCandidates(e).map((p) => `${p.letter}${String(p.accidental)}${String(p.octave)}`),
    );
    for (const p of solve(e))
      expect(allowed.has(`${p.letter}${String(p.accidental)}${String(p.octave)}`)).toBe(true);
  });
});

describe('each rule can be broken on its own', () => {
  it('a one-note change of a correct line breaks only that rule', () => {
    const wanted: CpRuleId[] = [
      'cpDissonance',
      'cpParallel',
      'cpDirect',
      'cpLeap',
      'cpRepeated',
      'cpForeign',
      'cpWeakDissonance',
      'cpSuspension',
      'cpDownbeatParallels',
    ];
    const seen = new Set<CpRuleId>();
    for (const species of [1, 2, 3, 4] as Species[]) {
      for (const id of ['fux-d', 'fux-c', 'fux-a', 'g-minor']) {
        const e = ex(id, species);
        const line = solve(e, 9);
        const candidates = cpCandidates(e);
        line.forEach((_, k) => {
          for (const p of candidates) {
            const changed = line.map((x, i) => (i === k ? p : x));
            const errors = counterpointErrors(checkCounterpoint(e, changed));
            const only = errors[0];
            if (errors.length === 1 && only) seen.add(only.rule);
          }
        });
      }
    }
    for (const r of wanted) expect(seen, r).toContain(r);
  }, 60_000);
});

describe('sound', () => {
  it('plays the c.f. in whole notes and holds a tied note over the barline', () => {
    const e: CpExercise = {
      cf: ps('D4 F4 E4 D4'),
      mode: { final: parsePitchName('D'), mode: 'dorian' },
      species: 4,
      cfAbove: false,
    };
    const sound = counterpointSound(e, ps('D5 C5 C♯5 D5'), 0.5);
    const cp = sound.notes.filter((n) => (n.midis[0] ?? 0) > 70);
    // The first half note (after the rest) is tied into bar 2: it sounds a whole note's length.
    expect(cp[0]).toEqual({ midis: [74], start: 1, length: 2 });
    expect(sound.notes.filter((n) => n.length === 2 && (n.midis[0] ?? 0) < 70)).toHaveLength(4);
  });
});

describe('notation', () => {
  it('puts the upper part first, with clefs by register', () => {
    const above = cpStaffLines(ex('fux-d', 1), []);
    expect(above.map((l) => [l.name, l.clef])).toEqual([
      ['Counterpoint', 'treble'],
      ['Cantus firmus', 'treble'],
    ]);
    const below = cpStaffLines(ex('fux-f', 1, true), []);
    expect(below.map((l) => [l.name, l.clef])).toEqual([
      ['Cantus firmus', 'bass'],
      ['Counterpoint', 'bass'],
    ]);
    expect(cpClefs({ cf: ps('C5 D5 E5'), cfAbove: true })).toEqual({ cf: 'treble', cp: 'treble' });
  });

  it('draws fourth species as a rest, then notes tied over the bar lines, each with its slot', () => {
    const [cp] = cpStaffLines(ex('c-major', 4), ps('G4 C5 B4 C5 B4 C5 B4 C5 B4 C5'), ['wrong']);
    expect(cp?.notes.slice(0, 4)).toEqual([
      { pitch: null, duration: 'h', rest: true },
      { pitch: parsePitch('G4'), duration: 'h', tie: true, mark: 'wrong', slot: 0 },
      { pitch: parsePitch('G4'), duration: 'h', mark: 'wrong' },
      { pitch: parsePitch('C5'), duration: 'h', tie: true, slot: 1 },
    ]);
    expect(cp?.notes.at(-1)).toEqual({ pitch: parsePitch('C5'), duration: 'w', slot: 9 });
  });

  it('spells a played key as a note of the mode', () => {
    const dorian = { final: parsePitchName('D'), mode: 'dorian' } as const;
    expect([61, 70, 66].map((m) => formatPitch(spellInMode(dorian, m)))).toEqual([
      'C♯4',
      'B♭4',
      'F♯4',
    ]);
    const minor = { final: parsePitchName('G'), mode: 'minor' } as const;
    expect([64, 66, 63].map((m) => formatPitch(spellInMode(minor, m)))).toEqual([
      'E4',
      'F♯4',
      'E♭4',
    ]);
  });
});
