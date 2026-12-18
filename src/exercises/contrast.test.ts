import { describe, expect, it } from 'vitest';
import { keyFromSignature } from '../engine/key';
import { onsets } from '../engine/nct';
import { pitchClass } from '../engine/pitch';
import { WHOLE } from '../engine/rhythm';
import {
  CONTRAST_TUNES,
  changedElements,
  contrastPlayback,
  contrastTune,
  DEFAULT_SETTINGS,
  ELEMENTS,
  flip,
  parseSettings,
  sectionSound,
} from './contrast';

describe('contrast between sections (book ch. 15)', () => {
  it.each(CONTRAST_TUNES.map((id) => [id]))(
    '%s: a chord tone on every strong beat, in major and in minor',
    (id) => {
      for (const sig of [-2, 0, 3]) {
        const tune = contrastTune(id, keyFromSignature(sig, 'major'));
        for (const harmony of ['major', 'minor'] as const) {
          const s = sectionSound(tune, { ...DEFAULT_SETTINGS, harmony });
          const starts = onsets(s.melody);
          s.melody.forEach((n, i) => {
            const at = starts[i] ?? 0;
            if (!n.pitch || at % (WHOLE / 2) !== 0) return;
            const step = (at / WHOLE) * 16;
            const span = s.spans.find((x) => step >= x.start && step < x.end);
            expect(
              span?.chord.tones.map(pitchClass),
              `${id} ${harmony} at ${String(step)}`,
            ).toContain(pitchClass(n.pitch));
          });
          for (const n of s.notes) for (const m of n.midis) expect(m >= 40 && m <= 96).toBe(true);
        }
      }
    },
  );

  it('changes one element at a time', () => {
    for (const e of ELEMENTS) {
      const b = flip(DEFAULT_SETTINGS, e);
      expect(changedElements(DEFAULT_SETTINGS, b)).toEqual([e]);
      expect(flip(b, e)[e]).not.toBe(b[e]);
    }
  });

  it('makes each change audible in the notes', () => {
    const tune = contrastTune(CONTRAST_TUNES[0] ?? '', keyFromSignature(0, 'major'));
    const base = sectionSound(tune, DEFAULT_SETTINGS).notes;
    const piano = (ns: typeof base) => ns.filter((n) => !n.voice);
    const loud = sectionSound(tune, parseSettings('loud')).notes;
    expect(Math.max(...loud.map((n) => n.velocity ?? 0))).toBeGreaterThan(
      Math.max(...base.map((n) => n.velocity ?? 0)),
    );
    const short = sectionSound(tune, parseSettings('staccato')).notes;
    expect(short.reduce((s, n) => s + n.length, 0)).toBeLessThan(
      base.reduce((s, n) => s + n.length, 0) / 2,
    );
    const high = sectionSound(tune, parseSettings('high')).notes;
    expect(high[0]?.midis[0]).toBe((base[0]?.midis[0] ?? 0) + 12);
    expect(sectionSound(tune, parseSettings('synth')).notes.some((n) => n.voice === 'lead')).toBe(
      true,
    );
    const thin = sectionSound(tune, parseSettings('thin')).notes;
    expect(thin.every((n) => n.midis.length === 1)).toBe(true);
    const eighths = sectionSound(tune, parseSettings('eighths')).notes;
    expect(piano(eighths).length).toBeGreaterThan(piano(base).length * 1.5);
  });

  it('plays sections one after another, named on a timeline', () => {
    const tune = contrastTune(CONTRAST_TUNES[0] ?? '', keyFromSignature(0, 'major'));
    const { timeline, notes } = contrastPlayback(tune, [
      { name: 'A', settings: DEFAULT_SETTINGS },
      { name: 'B', settings: parseSettings('minor, loud') },
    ]);
    expect(timeline.rows[0]?.spans.map((s) => s.label)).toEqual(['A', 'B']);
    expect(timeline.rows[0]?.spans[1]?.detail).toMatch(/minor.*loud/);
    const lastStart = Math.max(...notes.map((n) => n.start));
    expect(lastStart).toBeGreaterThan(timeline.rows[0]?.spans[1]?.start ?? 0);
    const hidden = contrastPlayback(tune, [{ name: 'A', settings: DEFAULT_SETTINGS }], {
      reveal: false,
    });
    expect(hidden.timeline.rows[0]?.spans[0]?.detail).toBe('A');
  });
});
