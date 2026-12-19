/**
 * Lesson widgets, ch. 35 (M9d), on original patterns (`exercises/processes.ts`).
 *
 * <ProcessPlayer pattern="E4 G4 A4 D5" kinds="additive|subtractive" />: a pattern going through a process, every version
 * a row, the note sounding marked.
 * <PhasePlayer pattern="A4 D5 E5 G4" />: two players on one pattern, one getting ahead by sliding or by jumping a step at
 * a time; or stop at any shift and hear it on its own. `x` in a pattern is a clap.
 */
import { useMemo, useState } from 'react';
import { formatPitchName, type Pitch, pitchToMidi } from '../../../engine/pitch';
import {
  phaseNotes,
  type PhaseSection,
  phaseSections,
  PROCESS_KINDS,
  PROCESS_NAMES,
  type ProcessKind,
  processStages,
  rotate,
  secondPlayerAt,
  shiftText,
  stageNotes,
  stageSteps,
} from '../../../engine/process';
import { DRUM_NOTES } from '../../../engine/texture';
import type { Timeline } from '../../../engine/timeline';
import { parsePattern } from '../../../exercises/processes';
import { Button } from '../Button';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';
import own from './ProcessPlayer.module.css';

type PatternNote = ReturnType<typeof parsePattern>[number];
const nameOf = (n: PatternNote | undefined) => (n === 'x' ? '●' : n ? formatPitchName(n) : '–');
const spoken = (n: PatternNote | undefined) =>
  n === 'x' ? 'clap' : n ? formatPitchName(n) : 'rest';

/** Eighth notes a minute is hard to picture, so the speed is quarter notes with two steps in each. */
const secondsAt = (bpm: number) => 30 / bpm;

function Speed({ bpm, onChange }: { bpm: number; onChange: (bpm: number) => void }) {
  return (
    <label>
      Tempo {bpm}{' '}
      <input
        type="range"
        min={80}
        max={220}
        step={4}
        value={bpm}
        aria-label="Tempo, quarter notes a minute"
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </label>
  );
}

const LENGTHS = [1, 2, 3, 4];

export function ProcessPlayer({
  pattern: text,
  kinds = PROCESS_KINDS.join('|'),
  title = 'Try it: a process',
}: {
  pattern: string;
  /** Processes to choose from, "|"-separated. */
  kinds?: string;
  title?: string;
}) {
  const pattern = useMemo(() => parsePattern(text), [text]);
  const choices = PROCESS_KINDS.filter((k) => kinds.split('|').includes(k));
  const [kind, setKind] = useState<ProcessKind>(choices[0] ?? 'additive');
  const [repeats, setRepeats] = useState(4);
  const [bpm, setBpm] = useState(160);
  const stages = useMemo(
    () => processStages(kind, pattern.length, { lengths: LENGTHS }),
    [kind, pattern],
  );
  const secondsPerStep = secondsAt(bpm);
  const sound = useMemo(
    () =>
      stageNotes(
        pattern.map((p) => (p && p !== 'x' ? pitchToMidi(p) : null)),
        stages,
        { repeats, secondsPerStep },
      ),
    [pattern, stages, repeats, secondsPerStep],
  );
  const timeline = useMemo(
    () => ({ length: sound.steps, secondsPerBeat: secondsPerStep }),
    [sound, secondsPerStep],
  );
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const change = (fn: () => void) => () => {
    stop();
    fn();
  };
  const stageNow =
    beat === null ? -1 : sound.spans.findIndex((s) => beat >= s.start && beat < s.end);
  const widest = Math.max(...stages.map(stageSteps));
  const notes = pattern.filter((p): p is Pitch => p !== null && p !== 'x');

  return (
    <section className={styles.widget} aria-label="Process player">
      <h3>{title}</h3>
      {choices.length > 1 && (
        <div className={styles.controls} role="group" aria-label="Process">
          {choices.map((k) => (
            <Button
              key={k}
              pressed={k === kind}
              onClick={change(() => {
                setKind(k);
              })}
            >
              {PROCESS_NAMES[k]}
            </Button>
          ))}
        </div>
      )}
      <LabelledStaff
        clef="treble"
        columns={notes.map((p) => [p])}
        under={notes.map((_, i) => String(i + 1))}
        label="The pattern"
      />
      <div className={styles.controls}>
        {beat === null ? (
          <Button
            onClick={() => {
              play(sound.notes);
            }}
          >
            ▶ Play
          </Button>
        ) : (
          <Button onClick={stop}>■ Stop</Button>
        )}
        <Speed
          bpm={bpm}
          onChange={(b) => {
            change(() => {
              setBpm(b);
            })();
          }}
        />
        <label>
          Each version{' '}
          <select
            value={repeats}
            onChange={(e) => {
              change(() => {
                setRepeats(Number(e.target.value));
              })();
            }}
          >
            {[1, 2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'once' : `${String(n)} times`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ol className={own.stages} aria-label="Versions">
        {stages.map((stage, s) => {
          const span = sound.spans[s];
          const into =
            s === stageNow && span && beat !== null ? (beat - span.start) % stageSteps(stage) : -1;
          let at = 0;
          return (
            <li
              key={s}
              className={s === stageNow ? own.now : undefined}
              aria-current={s === stageNow}
            >
              <span className={own.number}>{s + 1}</span>
              <span className={own.cells}>
                {stage.notes.map((n, i) => {
                  const from = at;
                  at += n.steps;
                  const on = into >= from && into < at;
                  return (
                    <span
                      key={i}
                      className={`${own.cell} ${on ? own.on : ''}`}
                      style={{ width: `${String((n.steps / widest) * 100)}%` }}
                    >
                      {nameOf(pattern[n.index])}
                    </span>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const HOLD = { slide: 3, jump: 4 };
const SLIDE = 3;
/** Repeats when one shift is played on its own. */
const ALONE = 8;

export function PhasePlayer({
  pattern: text,
  how: startHow = 'slide',
  title = 'Try it: shift a pattern',
}: {
  pattern: string;
  how?: 'slide' | 'jump';
  title?: string;
}) {
  const pattern = useMemo(() => parsePattern(text), [text]);
  const size = pattern.length;
  const [how, setHow] = useState(startHow);
  const [bpm, setBpm] = useState(152);
  const [shift, setShift] = useState(0);
  /** What's playing: the whole cycle, or one shift on its own. */
  const [alone, setAlone] = useState(false);
  const secondsPerStep = secondsAt(bpm);
  const sections = useMemo<PhaseSection[]>(
    () =>
      alone
        ? [{ shift, moving: false, start: 0, end: ALONE * size }]
        : phaseSections(size, { hold: HOLD[how], slide: how === 'slide' ? SLIDE : 0 }),
    [alone, shift, size, how],
  );
  const timeline = useMemo<Timeline>(
    () => ({
      rows: [
        {
          name: 'Steps ahead',
          spans: sections
            .filter((s) => !s.moving)
            .map((s) => ({
              start: s.start,
              end: s.end,
              label: String(s.shift % size),
              detail: shiftText(s.shift, size),
            })),
        },
      ],
      length: sections.at(-1)?.end ?? 0,
      beatsPerBar: 4,
      secondsPerBeat: secondsPerStep,
    }),
    [sections, size, secondsPerStep],
  );
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(timeline, origin, { until });
  const now = beat === null ? undefined : sections.find((s) => beat >= s.start && beat < s.end);
  const start = (parts: readonly PhaseSection[]) => {
    const claps = pattern.includes('x');
    const midis = (clap: number) =>
      pattern.map((p) => (p === 'x' ? clap : p ? pitchToMidi(p) : null));
    play(
      phaseNotes(midis(DRUM_NOTES.clave), parts, {
        second: midis(DRUM_NOTES.stick),
        secondsPerStep,
        voices: claps ? ['drums', 'drums'] : ['piano', 'lead'],
      }),
    );
  };
  const ahead = now?.shift ?? shift;
  const second = rotate(pattern, ahead);
  // Both rows are read in time with the first player; while sliding, the second falls between two steps.
  const first = beat === null ? -1 : Math.floor(beat % size);
  const secondNow =
    now && beat !== null ? Math.floor((secondPlayerAt(now, size, beat) - ahead + size) % size) : -1;
  const row = (name: string, notes: readonly PatternNote[], on: number) => (
    <tr>
      <th scope="row">{name}</th>
      {notes.map((n, i) => (
        <td
          key={i}
          className={`${own.step} ${i === on ? own.on : ''}`}
          aria-label={spoken(n)}
          aria-current={i === on ? 'true' : undefined}
        >
          {nameOf(n)}
        </td>
      ))}
    </tr>
  );

  return (
    <section className={styles.widget} aria-label="Phase player">
      <h3>{title}</h3>
      <div className={styles.controls} role="group" aria-label="How the second player gets ahead">
        {(['slide', 'jump'] as const).map((h) => (
          <Button
            key={h}
            pressed={h === how}
            onClick={() => {
              stop();
              setHow(h);
              setAlone(false);
            }}
          >
            {h === 'slide' ? 'Slide ahead' : 'Jump a step'}
          </Button>
        ))}
        <Speed
          bpm={bpm}
          onChange={(b) => {
            stop();
            setBpm(b);
          }}
        />
      </div>
      <div className={styles.controls}>
        {beat === null ? (
          <Button
            onClick={() => {
              setAlone(false);
              start(phaseSections(size, { hold: HOLD[how], slide: how === 'slide' ? SLIDE : 0 }));
            }}
          >
            ▶ Play the whole cycle
          </Button>
        ) : (
          <Button onClick={stop}>■ Stop</Button>
        )}
        <label>
          or stay{' '}
          <select
            aria-label="Shift to hear on its own"
            value={shift}
            onChange={(e) => {
              stop();
              setShift(Number(e.target.value));
              setAlone(true);
            }}
          >
            {pattern.map((_, k) => (
              <option key={k} value={k}>
                {shiftText(k, size)}
              </option>
            ))}
          </select>
        </label>
        <Button
          onClick={() => {
            setAlone(true);
            start([{ shift, moving: false, start: 0, end: ALONE * size }]);
          }}
        >
          ▶ Play this shift
        </Button>
      </div>
      <table className={own.phase} aria-label="Both players, step by step">
        <tbody>
          {row('1st', pattern, first)}
          {row('2nd', second, secondNow)}
        </tbody>
      </table>
      <p className={styles.caption} role="status">
        {now?.moving
          ? `The second player was ${shiftText(now.shift, size)}, and is speeding up to be ${shiftText(now.shift + 1, size)}.`
          : `The second player is ${shiftText(ahead, size)}.`}
      </p>
      {!alone && <FormTimeline timeline={timeline} beat={beat} label="The cycle" />}
    </section>
  );
}
