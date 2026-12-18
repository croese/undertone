import { describe, expect, it } from 'vitest';
import { TEXTURE_PROGRESSIONS } from '../content/textureProgressions';
import { C_MAJOR, keyFromSignature } from '../engine/key';
import { pitchClass, pitchToMidi } from '../engine/pitch';

const C4 = { letter: 'C', accidental: 0, octave: 4 } as const;
import { ACCOMPANIMENT_IDS, ACCOMPANIMENTS } from '../engine/texture';
import { chordSpans, realize, textureExample } from './textures';

const STEPS = { w: 16, h: 8, q: 4, '8': 2, '16': 1 } as const;

describe('accompaniment patterns over a progression', () => {
  it.each(TEXTURE_PROGRESSIONS.map((p) => [p.id]))(
    'chorale over %s: a new harmony every half bar, a moving bass, the top voice moving',
    (id) => {
      const ex = textureExample('chorale', id, C_MAJOR);
      expect(ex.spans).toHaveLength(8);
      ex.spans.forEach((s, i) => {
        expect(s.end - s.start).toBe(8);
        const next = ex.spans[(i + 1) % ex.spans.length];
        expect(next?.numeral).not.toBe(s.numeral);
        expect(['I', 'ii', 'IV', 'V', 'vi']).toContain(s.numeral);
      });
      // Each bar starts on the progression's own chord.
      const bars = TEXTURE_PROGRESSIONS.find((p) => p.id === id)?.bars.split(' ');
      expect(ex.spans.filter((_, i) => i % 2 === 0).map((s) => s.numeral)).toEqual(bars);
      const bass = ex.parts.find((p) => p.role === 'bass')?.notes ?? [];
      const top = ex.parts.find((p) => p.role === 'chord')?.notes ?? [];
      const midi = (n: (typeof bass)[number] | undefined) => pitchToMidi(n?.pitches.at(-1) ?? C4);
      // The melody moves on every note; the bass within every half bar (root, then third).
      top.slice(1).forEach((n, i) => {
        expect(midi(n)).not.toBe(midi(top[i]));
      });
      for (let i = 0; i < bass.length; i += 2) expect(midi(bass[i + 1])).not.toBe(midi(bass[i]));
    },
  );

  it('writes repeated quarter-note chords as quarters, and plays them a little detached', () => {
    const ex = textureExample('quarters', 'plain', C_MAJOR);
    const chords = ex.lines[0]?.notes.filter((n) => n.pitch) ?? [];
    expect(chords.slice(0, 4).map((n) => n.duration)).toEqual(['q', 'q', 'q', 'q']);
    const step = 60 / ex.bpm / 4;
    const first = ex.sound.find((n) => n.midis.length > 1);
    expect(first?.length).toBeCloseTo(3 * step);
  });

  it.each(ACCOMPANIMENT_IDS.map((id) => [id]))(
    '%s: fills every bar on the staff, in range, in every key',
    (id) => {
      for (const p of TEXTURE_PROGRESSIONS)
        for (const sig of [-3, 0, 3]) {
          const ex = textureExample(id, p.id, keyFromSignature(sig, 'major'));
          for (const line of ex.lines) {
            // Bar by bar, the values add up to a whole bar.
            let at = 0;
            for (const n of line.notes) {
              const len = STEPS[n.duration] * (n.dots ? 1.5 : 1);
              expect(Math.floor(at / 16)).toBe(Math.floor((at + len - 1) / 16));
              at += len;
            }
            expect(at).toBe(64);
          }
          for (const n of ex.sound) {
            expect(n.length).toBeGreaterThan(0);
            if (n.voice === 'drums') continue;
            for (const m of n.midis) expect(m >= 40 && m <= 84).toBe(true);
          }
          // Every pitched note is a tone of the chord it sounds over (or anticipates).
          for (const part of ex.parts)
            for (const note of part.notes) {
              const span =
                ex.spans.find((s) => note.start >= s.start && note.start < s.end) ?? ex.spans[0];
              const next = ex.spans.find((s) => s.start > note.start);
              const pcs = (s: typeof span) => s?.chord.tones.map(pitchClass) ?? [];
              for (const q of note.pitches)
                expect([...pcs(span), ...pcs(next)]).toContain(pitchClass(q));
            }
        }
    },
  );

  it('writes the "1 (2) &" chord as an eighth tied to a half, the numeral under the bass', () => {
    const ex = textureExample('oneTwoAnd', 'axis', C_MAJOR);
    const chords = ex.lines.find((l) => l.name === 'Chords');
    expect(chords?.notes.slice(0, 3).map((n) => [n.duration, n.dots ?? 0, !!n.tie])).toEqual([
      ['q', 1, false],
      ['8', 0, true],
      ['h', 0, false],
    ]);
    expect(ex.lines.at(-1)?.notes[0]?.below).toBe('I');
  });

  it('lets a note pushed ahead of the bar line take the next chord (the Barbara Ann rhythm)', () => {
    const spans = chordSpans('I V vi IV', C_MAJOR);
    const [chords] = realize(ACCOMPANIMENTS.barbaraAnn, spans, ['bass', 'kick', 'snare']);
    const pushed = chords?.notes.find((n) => n.start === 14);
    // The "and" of 4 in bar 1 sounds V (G B D), not I.
    expect(pushed?.pitches.map((p) => p.letter).sort()).toEqual(['B', 'D', 'G']);
  });

  it('gives the chorale a moving top voice, the chord close under it', () => {
    const ex = textureExample('chorale', 'plain', C_MAJOR);
    const chorale = ex.parts.find((p) => p.role === 'chord');
    const tops =
      chorale?.notes.map((n) =>
        pitchToMidi(n.pitches.at(-1) ?? { letter: 'C', accidental: 0, octave: 4 }),
      ) ?? [];
    expect(tops.length).toBe(16);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).not.toBe(tops[i - 1]);
    for (const n of chorale?.notes ?? []) {
      const ms = n.pitches.map(pitchToMidi);
      expect(Math.max(...ms) - Math.min(...ms)).toBeLessThan(12);
    }
  });

  it('mutes parts, and plays drums on their General MIDI notes', () => {
    const ex = textureExample('reggaeton', 'axis', C_MAJOR, { muted: ['chord'] });
    expect(ex.parts.map((p) => p.role)).toEqual(['kick', 'snare', 'bass']);
    expect(ex.grid.rows.map((g) => g.name)).toEqual(['Kick drum', 'Snare drum', 'Bass']);
    const kicks = ex.sound.filter((n) => n.voice === 'drums' && n.midis[0] === 36);
    expect(kicks).toHaveLength(16);
  });
});
