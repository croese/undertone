import { describe, expect, it } from 'vitest';
import { POP_SECTION_DATA } from '../../content/popSections';
import { C_MAJOR, keyFromSignature } from '../../engine/key';
import { melodyTicks, parseMelody } from '../../engine/melody';
import { onsets } from '../../engine/nct';
import { barChords, classifyPopForm, POP_FORMS } from '../../engine/popForm';
import { pitchClass } from '../../engine/pitch';
import { WHOLE } from '../../engine/rhythm';
import { parseRoman } from '../../engine/roman';
import { createRng } from '../framework/rng';
import { buildSketch, SKETCHES, sketchSound, sketchTimeline } from '../popSketch';
import { popFormGenerator } from './popForm';

describe('pop sketches', () => {
  it.each(POP_SECTION_DATA.map((d) => [d.id, d]))(
    '%s: a bar of melody to each bar of chords, a chord tone on every strong beat',
    (_, d) => {
      const bars = d.bars.split(' ');
      const melody = parseMelody(d.melody);
      const starts = onsets(melody);
      expect(melodyTicks(melody)).toBe(bars.length * WHOLE);
      const sketch = buildSketch(d.id, C_MAJOR);
      expect(sketch.length).toBe(bars.length * 4);
      melody.forEach((n, i) => {
        const at = starts[i] ?? 0;
        expect(at).toBeLessThan(bars.length * WHOLE);
        if (!n.pitch || at % (WHOLE / 2) !== 0) return;
        const bar = bars[Math.floor(at / WHOLE)] as string;
        const chords = barChords(bar);
        const numeral = chords[Math.floor(((at % WHOLE) / WHOLE) * chords.length)] as string;
        const chord = parseRoman(numeral.replace(/7$/, ''), C_MAJOR);
        if (!chord) throw new Error(`not a numeral: ${numeral}`);
        const tones = chord.tones.map(pitchClass);
        // The blues' 7ths, and its blue 3rd over I.
        if (d.sevenths)
          tones.push((pitchClass(chord.root) + 10) % 12, (pitchClass(chord.root) + 3) % 12);
        expect(tones, `${d.id} at tick ${String(at)}`).toContain(pitchClass(n.pitch));
      });
    },
  );

  it.each(POP_FORMS.map((f) => [f]))('%s sketches are that form', (form) => {
    // More than one tune for each form, so a form isn't learnt as one tune (PR 21).
    expect(SKETCHES[form].length).toBeGreaterThanOrEqual(2);
    for (const text of SKETCHES[form]) {
      for (const sig of [-3, 0, 2, 4]) {
        const sketch = buildSketch(text, keyFromSignature(sig, 'major'));
        expect(classifyPopForm(sketch.sections)).toBe(form);
        const notes = sketchSound(sketch);
        const midis = notes.flatMap((n) => n.midis);
        expect(Math.min(...midis)).toBeGreaterThanOrEqual(40);
        expect(Math.max(...midis)).toBeLessThanOrEqual(84);
        const end = Math.max(...notes.map((n) => n.start + n.length));
        expect(end).toBeLessThanOrEqual(sketch.length * 0.5 + 0.01);
      }
    }
  });

  it('times a section played on its own from 0', () => {
    const sketch = buildSketch(SKETCHES.aaba[0] ?? '', C_MAJOR);
    const b = sketchSound(sketch, [2]);
    expect(Math.min(...b.map((n) => n.start))).toBe(0);
    const t = sketchTimeline(sketch, { only: [2] });
    expect(t.length).toBe(32);
    expect(t.rows[0]?.spans[0]).toMatchObject({ start: 0, end: 32, label: 'B (bridge)' });
  });
});

describe('pop forms: the drill', () => {
  const all = popFormGenerator.parse({
    kinds: ['form', 'type', 'openClosed'],
    forms: [...POP_FORMS],
    maxKeyAccidentals: 3,
  });

  it('checks its own answers, across seeds and modes', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const mode = seed % 2 ? 'read' : 'hear';
      const q = popFormGenerator.generate(createRng(seed), all, mode);
      const a = popFormGenerator.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(a.id);
      expect(popFormGenerator.check(q, a).correct).toBe(true);
      if (mode === 'read' && q.data.kind === 'form') expect(a.id).not.toBe('verseChorusSimple');
      expect(q.prompt.timeline).toBeDefined();
    }
    for (const id of [...POP_FORMS, 'open', 'closed']) expect(seen).toContain(id);
  });

  it('read: numbered sections with chords; hear: no chords', () => {
    const p = popFormGenerator.parse({});
    const read = popFormGenerator.generate(createRng(1), p, 'read');
    expect(read.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Sections', 'Chords']);
    expect(read.prompt.timeline?.rows[0]?.spans[0]?.label).toBe('1');
    const hear = popFormGenerator.generate(createRng(1), p, 'hear');
    expect(hear.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Sections']);
  });

  it('explains, names the sections in the feedback, and focuses a confusion', () => {
    const p = popFormGenerator.parse({ forms: ['aaba', 'abac'] });
    const q = popFormGenerator.generate(createRng(4), p, 'read');
    const a = popFormGenerator.solve(q);
    if (a.kind !== 'choice') throw new Error('not a choice');
    const wrong = a.id === 'aaba' ? 'abac' : 'aaba';
    const r = popFormGenerator.check(q, { kind: 'choice', id: wrong });
    expect(r.feedback.message).toMatch(/By their chords they go A/);
    expect(r.feedback.timeline?.rows[0]?.spans[0]?.label).toBe('A');
    if (!r.confusion) throw new Error('no confusion');
    expect(popFormGenerator.focus?.(p, r.confusion)?.forms.sort()).toEqual(['aaba', 'abac']);
  });

  it('open or closed explains by the last chord', () => {
    const p = popFormGenerator.parse({ kinds: ['openClosed'] });
    const q = popFormGenerator.generate(createRng(3), p, 'read');
    const r = popFormGenerator.check(q, popFormGenerator.solve(q));
    expect(r.feedback.message).toMatch(/It (ends|closes) on .*(open|closed)/);
    expect(q.prompt.timeline?.rows[0]?.spans).toHaveLength(1);
  });

  it('never gives the answer away in an open-or-closed prompt, read or hear (PR 21)', () => {
    const p = popFormGenerator.parse({ kinds: ['openClosed'], forms: [...POP_FORMS] });
    for (const mode of ['read', 'hear'] as const) {
      for (let seed = 1; seed <= 60; seed++) {
        const q = popFormGenerator.generate(createRng(seed), p, mode);
        const spans = q.prompt.timeline?.rows.flatMap((r) => r.spans) ?? [];
        expect(spans.length).toBeGreaterThan(0);
        for (const s of spans)
          expect(`${s.label} ${s.detail ?? ''}`).not.toMatch(/\b(open|closed)\b/i);
        expect(q.prompt.text.replace('open or closed', '')).not.toMatch(/\b(open|closed)\b/i);
        // The feedback still says it.
        const r = popFormGenerator.check(q, popFormGenerator.solve(q));
        expect(r.feedback.timeline?.rows[0]?.spans[0]?.detail).toMatch(/(open|closed)$/);
      }
    }
  });
});
