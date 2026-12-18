/**
 * Lesson widget, ch. 30.7 (M7d): the book's four-bar invention exposition, I–I–V–V–I, built from a theme in
 * `content/fugueThemes.ts` (`engine/fugue.ts` `inventionExposition`). Pick a theme, play it, and turn the
 * book's two adjustments off to hear what they fix: the bass landing on 5̂ under V and on 1̂ at the end, and
 * in minor the raised 6th and 7th when the theme goes up a 5th.
 *
 * <InventionExposition theme="d-minor" />
 */
import { useMemo, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { inventionExposition } from '../../../engine/fugue';
import { melodyClef, melodySound, melodyStaffLine } from '../../../engine/melody';
import type { CpMark } from '../../../engine/counterpoint';
import { degreeOfLetter, formatKey } from '../../../engine/key';
import { formatPitch } from '../../../engine/pitch';
import { INVENTION_THEMES, inventionTheme } from '../../../exercises/fugueThemes';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import styles from './Lesson.module.css';

const QUARTER = 0.4;

export function InventionExposition({ theme: initial = 'c-major' }: { theme?: string }) {
  const { audio } = useServices();
  const stop = useRef<(() => void) | null>(null);
  const [id, setId] = useState(initial);
  const [landing, setLanding] = useState(true);
  const [raised, setRaised] = useState(true);
  const theme = inventionTheme(id);
  if (!theme) throw new Error(`Unknown invention theme "${id}"`);
  const minor = theme.key.mode === 'minor';
  const x = useMemo(
    () => inventionExposition(theme, theme.key, { landing, raised }),
    [theme, landing, raised],
  );
  // Where the adjustments go (always worked out with both on): marked as fixed when on, as the problem when off.
  const full = useMemo(
    () => inventionExposition(theme, theme.key, { landing: true, raised: true }),
    [theme],
  );
  const marks = { upper: [] as (CpMark | undefined)[], lower: [] as (CpMark | undefined)[] };
  for (const a of full.adjustments) {
    const on = a.reason === 'landing' ? landing : raised;
    for (const i of a.notes) marks[a.voice][i] = on ? 'expected' : 'wrong';
  }
  const lines = [
    melodyStaffLine('Upper', 'treble', x.upper, marks.upper),
    melodyStaffLine('Lower', melodyClef(x.lower), x.lower, marks.lower),
  ];
  const play = () => {
    stop.current?.();
    stop.current = audio.playTimed([
      ...melodySound(x.upper, QUARTER),
      ...melodySound(x.lower, QUARTER),
    ]);
  };
  const deg = (p: Parameters<typeof formatPitch>[0]) =>
    `${formatPitch(p)} (${String(degreeOfLetter(theme.key, p.letter))}̂)`;
  const description = [
    `Bar 1, ${x.harmony[0] ?? ''}: the theme in the upper voice, over the tonic.`,
    `Bar 2, ${x.harmony[1] ?? ''}: the theme in the bass, an octave lower; the upper voice holds the note the theme led to.`,
    `Bar 3, ${x.harmony[2] ?? ''}: the theme a 5th up in the upper voice${minor && raised ? ', with the raised 6th and 7th' : ''}; the bass holds the note its statement led to.`,
    `Bar 4, ${x.harmony[3] ?? ''}: the same, an octave lower, in the bass.`,
    `Bar 5, ${x.harmony[4] ?? ''}: the tonic in the bass and 3̂ a 10th above.`,
  ];
  const notes = full.adjustments.map((a) => {
    const on = a.reason === 'landing' ? landing : raised;
    const where = `bar ${String(a.bar + 1)}`;
    if (a.reason === 'landing') {
      const [from, to] = [a.from[0], a.to[0]];
      if (!from || !to) return '';
      return on
        ? `In ${where} the bass lands on ${deg(to)} instead of ${deg(from)}, so the harmony is clear: ${a.bar === 2 ? 'V has its root in the bass' : 'the tonic comes back in the bass'}.`
        : `In ${where} the bass lands on ${deg(from)}, ${a.bar === 2 ? 'which isn’t in V' : 'not the tonic'}: turn the landings back on to hear ${deg(to)}.`;
    }
    const [plain, made] = [a.from.map(formatPitch).join(' '), a.to.map(formatPitch).join(' ')];
    return on
      ? `In ${where} the theme a 5th up uses the raised 6th and 7th (${made}, not ${plain}): the notes of V.`
      : `In ${where} the theme a 5th up keeps the key’s own 6th and 7th (${plain}), which clash with V: turn the raised notes back on to hear ${made}.`;
  });
  return (
    <section className={styles.widget} aria-label="Invention exposition">
      <h3>Try it: lay out an invention exposition</h3>
      <div className={styles.controls} role="group" aria-label="Theme">
        {INVENTION_THEMES.map((t) => (
          <Button
            key={t.id}
            pressed={t.id === id}
            onClick={() => {
              setId(t.id);
            }}
          >
            {formatKey(t.key)}
          </Button>
        ))}
      </div>
      <div className={styles.controls}>
        <Button onClick={play}>▶ Play</Button>
        <Button
          pressed={landing}
          onClick={() => {
            setLanding(!landing);
          }}
        >
          Bass lands on 5̂, then 1̂
        </Button>
        {minor && (
          <Button
            pressed={raised}
            onClick={() => {
              setRaised(!raised);
            }}
          >
            Raised 6th and 7th under V
          </Button>
        )}
      </div>
      <div className={styles.staffWrap}>
        <Staff
          clef="treble"
          keySignature={theme.key}
          columns={[]}
          lines={lines}
          label={`An invention exposition in ${formatKey(theme.key)}`}
        />
      </div>
      <ol className={styles.steps} aria-label="The plan, bar by bar">
        {description.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ol>
      {notes.length > 0 && (
        <ul className={styles.steps} aria-label="The adjustments">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
