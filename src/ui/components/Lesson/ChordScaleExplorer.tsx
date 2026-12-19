/**
 * Lesson widget, ch. 31.10 (M9b; PLAN §8: chord-scale table). Type or choose a chord and follow the book's method: its
 * notes as a scale, the gaps and what can fill them, then each scale that fits, on the staff and playable over
 * the chord (`engine/chordScale.ts`).
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  chordGaps,
  fittingScales,
  SCALE_INFO,
  scaleOverChord,
  usualScales,
} from '../../../engine/chordScale';
import { type JazzChord, memberName, parseJazzSymbol, stackJazzChord } from '../../../engine/jazz';
import {
  formatPitch,
  formatPitchName,
  midiToPitchCandidates,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
} from '../../../engine/pitch';
import type { ScaleType } from '../../../engine/scale';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

/** The book's table (§31.10), one chord a row. */
const TABLE = [
  ['Δ7', 'Δ7(♯11)', 'Δ7(♯5)'],
  ['m7', 'm7(♭5)', 'm9(♭5)', '°7', 'mΔ7', 'm6/9'],
  ['7', '9(♯11)', '7(♯5)', '7(♭5)', '7(♭9)', '7(♯9)', '7(♯11,♯9)', '7(♯9,♯5)'],
] as const;
const ROWS = ['Major', 'Minor and diminished', 'Dominant'];

function read(text: string): { chord: JazzChord } | { error: string } {
  try {
    return { chord: parseJazzSymbol(text) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'I can’t read that symbol.' };
  }
}

/** "G to B: A; D to F♯: E", spelled as in the first scale that fills the gap that way. */
function gapText(chord: JazzChord): string {
  const scales = fittingScales(chord).map((t) => scaleOverChord(chord, t));
  const at = (p: PitchName) => (pitchClass(p) - pitchClass(chord.root) + 12) % 12;
  const chordName = (offset: number) => {
    const p = chord.shown.find((t) => at(t) === offset % 12);
    return p ? formatPitchName(p) : '';
  };
  const fillNames = (fill: readonly number[]) => {
    const notes = scales.find((s) => fill.every((f) => s.some((n) => at(n.pitch) === f)));
    return fill
      .map((f) => {
        const p =
          notes?.find((n) => at(n.pitch) === f)?.pitch ??
          midiToPitchCandidates(60 + pitchClass(chord.root) + f)[0];
        return p ? formatPitchName(p) : '';
      })
      .join(' and ');
  };
  const gaps = chordGaps(chord).map(
    (g) => `${chordName(g.from)} to ${chordName(g.to)}: ${g.fills.map(fillNames).join(', or ')}`,
  );
  return gaps.length > 0
    ? `Gaps to fill. ${gaps.join('; ')}.`
    : 'No gaps to fill: the chord’s notes already make a scale.';
}

export function ChordScaleExplorer({ start = 'GΔ7(♯11)' }: { start?: string }) {
  const { audio } = useServices();
  const id = useId();
  const [text, setText] = useState(start);
  const [chord, setChord] = useState(() => parseJazzSymbol(start));
  const [picked, setPicked] = useState<ScaleType | null>(null);
  const result = read(text);

  const usual = usualScales(chord);
  const others = fittingScales(chord).filter((t) => !usual.includes(t));
  const type = picked && [...usual, ...others].includes(picked) ? picked : usual[0];
  const root = formatPitchName(chord.root);
  const notes = type ? scaleOverChord(chord, type) : [];
  const top: Pitch = { ...chord.root, octave: 5 };
  const columns = [...notes.map((n) => [n.pitch]), [top]];
  const gaps = gapText(chord);
  // Within one octave, upwards: a 9th sits next to the root.
  const inOrder = chord.shown
    .map((p, i) => ({
      p,
      at: (pitchClass(p) - pitchClass(chord.root) + 12) % 12,
      m: chord.members[i],
    }))
    .sort((a, b) => a.at - b.at);

  const show = (next: string) => {
    setText(next);
    const r = read(next);
    if ('chord' in r) setChord(r.chord);
  };
  const play = (t: ScaleType) => {
    const step = 0.4;
    const scale = [...scaleOverChord(chord, t).map((n) => n.pitch), top].map(pitchToMidi);
    const under = stackJazzChord(chord, 3).map(pitchToMidi);
    const whole = 0.8 + scale.length * step + 0.8;
    audio.playTimed([
      { midis: under, start: 0, length: whole, velocity: 60 },
      ...scale.map((m, i) => ({ midis: [m], start: 0.8 + i * step, length: step })),
    ]);
  };
  const choose = (t: ScaleType) => {
    setPicked(t);
    play(t);
  };
  const scaleButtons = (types: readonly ScaleType[]) =>
    types.map((t) => (
      <Button
        key={t}
        pressed={t === type}
        onClick={() => {
          choose(t);
        }}
      >
        {root} {SCALE_INFO[t].name}
      </Button>
    ));

  return (
    <section className={styles.widget} aria-label="Chords and their scales">
      <h3>Try it: find a scale for a chord</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-symbol`}>Chord</label>
        <input
          id={`${id}-symbol`}
          value={text}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={'error' in result}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            show(e.target.value);
          }}
        />
      </div>
      <p id={`${id}-help`} className={styles.caption} role="status">
        {'error' in result ? result.error : `Read as ${chord.symbol}.`}
      </p>
      {TABLE.map((row, i) => (
        <div key={ROWS[i]} className={styles.controls} role="group" aria-label={ROWS[i]}>
          <span>{ROWS[i]}</span>
          {row.map((s) => (
            <Button
              key={s}
              pressed={chord.suffix === s}
              onClick={() => {
                show(root + s);
              }}
            >
              {root + s}
            </Button>
          ))}
        </div>
      ))}
      <ol>
        <li>
          The chord’s notes in one octave: {inOrder.map((n) => formatPitchName(n.p)).join(' ')} (
          {inOrder.map((n) => (n.m ? memberName(n.m) : '')).join(' ')}).
        </li>
        <li>{gaps}</li>
        <li>
          {usual.length > 0
            ? `With no two half steps in a row, that makes${others.length > 0 ? ' (the usual choices first)' : ''}:`
            : 'No scale passes: whatever fills the gaps puts two half steps in a row, or a major 3rd in a minor chord.'}
        </li>
      </ol>
      {usual.length > 0 && (
        <div className={styles.controls} role="group" aria-label="Scales that fit">
          {scaleButtons(usual)}
        </div>
      )}
      {others.length > 0 && (
        <div className={styles.controls} role="group" aria-label="Also possible">
          <span>Also possible</span>
          {scaleButtons(others)}
        </div>
      )}
      {type && (
        <>
          <div className={styles.tableWrap}>
            <LabelledStaff
              clef="treble"
              columns={columns}
              under={[...notes.map((n) => n.member ?? `(${n.degree})`), '1']}
              width={80 + columns.length * 48}
              label={`${root} ${SCALE_INFO[type].name}: ${columns.flat().map(formatPitch).join(' ')}`}
            />
          </div>
          <div className={styles.controls}>
            <Button
              onClick={() => {
                play(type);
              }}
            >
              ▶ Scale over the chord
            </Button>
          </div>
          <p className={styles.caption}>
            {root} {SCALE_INFO[type].name}: {SCALE_INFO[type].about}
            {SCALE_INFO[type].also ? ` (also: ${SCALE_INFO[type].also})` : ''}. Under each note: its
            number in the chord, or in brackets if it only fills a gap.
          </p>
        </>
      )}
    </section>
  );
}
