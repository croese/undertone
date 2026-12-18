/**
 * Lesson widget, ch. 14 (M8c): an accompaniment pattern (`engine/texture.ts`) over a progression, on staves and
 * a step grid, played with the grid and the chords following. As a figure it shows one pattern; with `patterns`
 * it's the pattern player: choose the pattern, the progression and the tempo, and mute parts.
 *
 * <PatternPlayer pattern="alberti" caption="…" />
 * <PatternPlayer patterns="threeThreeTwo sonClave reggaeton" />
 * <PatternPlayer pattern="reggae" quiz caption="Name it." />
 */
import { useMemo, useState } from 'react';
import { TEXTURE_PROGRESSIONS } from '../../../content/textureProgressions';
import { formatKey } from '../../../engine/key';
import {
  ACCOMPANIMENT_IDS,
  ACCOMPANIMENTS,
  type AccompanimentId,
  type PatternPart,
} from '../../../engine/texture';
import { keyOf } from '../../../exercises/motives';
import { partName, textureExample } from '../../../exercises/textures';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import { StepGrid } from '../StepGrid/StepGrid';
import { FormTimeline } from '../Timeline/FormTimeline';
import { usePlayback, usePlayhead } from '../Timeline/usePlayback';
import styles from './Lesson.module.css';

export interface PatternPlayerProps {
  /** The pattern shown first. */
  pattern?: AccompanimentId;
  /** Patterns to choose from, space-separated ids: makes it the pattern player. */
  patterns?: string;
  progression?: string;
  keyName?: string;
  /** Hide the pattern's name, staff and grid until asked ("Your turn"). */
  quiz?: boolean;
  caption?: string;
}

const isPattern = (id: string): id is AccompanimentId =>
  (ACCOMPANIMENT_IDS as readonly string[]).includes(id);

export function PatternPlayer({
  pattern,
  patterns,
  progression = 'axis',
  keyName = 'C major',
  quiz = false,
  caption,
}: PatternPlayerProps) {
  const choices = useMemo(() => (patterns ?? '').split(/\s+/).filter(isPattern), [patterns]);
  const [id, setId] = useState<AccompanimentId>(pattern ?? choices[0] ?? 'alberti');
  const [prog, setProg] = useState(progression);
  const [bpm, setBpm] = useState<number | null>(null);
  const [muted, setMuted] = useState<PatternPart['role'][]>([]);
  const [shown, setShown] = useState(!quiz);
  const k = useMemo(() => keyOf(keyName), [keyName]);
  const a = ACCOMPANIMENTS[id];
  const tempo = bpm ?? a.bpm;
  const ex = useMemo(
    () => textureExample(id, prog, k, { bpm: tempo, muted }),
    [id, prog, k, tempo, muted],
  );
  const { play, stop, origin, until } = usePlayback();
  const beat = usePlayhead(ex.timeline, origin, { until });
  const playing = beat !== null;
  const player = choices.length > 0;

  const choose = (next: AccompanimentId) => {
    stop();
    setId(next);
    setBpm(null);
    setMuted([]);
  };
  const toggle = (role: PatternPart['role']) => {
    stop();
    setMuted((m) => (m.includes(role) ? m.filter((r) => r !== role) : [...m, role]));
  };
  const name = shown ? a.name : 'An accompaniment';
  return (
    <figure className={player ? styles.widget : styles.example} aria-label={caption ?? name}>
      {player && <h3>Try it: the pattern player</h3>}
      {player && (
        <div className={styles.controls} role="group" aria-label="Pattern">
          {choices.map((c) => (
            <Button
              key={c}
              pressed={c === id}
              onClick={() => {
                choose(c);
              }}
            >
              {ACCOMPANIMENTS[c].name}
            </Button>
          ))}
        </div>
      )}
      {player && (
        <div className={styles.controls} role="group" aria-label="Progression">
          {TEXTURE_PROGRESSIONS.map((p) => (
            <Button
              key={p.id}
              pressed={p.id === prog}
              onClick={() => {
                stop();
                setProg(p.id);
              }}
            >
              {p.name}
            </Button>
          ))}
        </div>
      )}
      <div className={styles.controls}>
        {playing ? (
          <Button onClick={stop}>■ Stop</Button>
        ) : (
          <Button
            onClick={() => {
              play(ex.sound);
            }}
          >
            ▶ Play
          </Button>
        )}
        {player && (
          <label>
            Tempo {tempo}{' '}
            <input
              type="range"
              min={50}
              max={160}
              step={2}
              value={tempo}
              aria-label="Tempo, quarter notes a minute"
              onChange={(e) => {
                stop();
                setBpm(Number(e.target.value));
              }}
            />
          </label>
        )}
        {!shown && (
          <Button
            onClick={() => {
              setShown(true);
            }}
          >
            Show the pattern
          </Button>
        )}
      </div>
      {player && (
        <div className={styles.controls} role="group" aria-label="Parts">
          {a.parts.map((p) => (
            <Button
              key={p.role}
              pressed={!muted.includes(p.role)}
              onClick={() => {
                toggle(p.role);
              }}
            >
              {partName(a, p.role)}
            </Button>
          ))}
        </div>
      )}
      {shown && (
        <>
          {ex.lines.length > 0 && (
            <div className={styles.staffWrap}>
              <Staff
                clef="treble"
                keySignature={ex.key}
                columns={[]}
                lines={ex.lines}
                barsPerSystem={2}
                fitBars
                label={`${a.name} over ${ex.spans.map((s) => s.numeral).join(' ')} in ${formatKey(k)}`}
              />
            </div>
          )}
          <StepGrid grid={ex.grid} beat={beat} label={`${a.name}, step by step`} />
        </>
      )}
      <FormTimeline timeline={ex.timeline} beat={beat} label="Chords" />
      {shown && <p className={styles.caption}>{`${a.name}: ${a.hint}`}</p>}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
