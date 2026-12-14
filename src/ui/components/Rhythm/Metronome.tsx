/**
 * Metronome (M5; PLAN §8 chapter 4 widget): a click on every beat of the meter, the first beat of each
 * bar accented, optionally every division too (two per beat in simple meters, three in compound).
 *
 * The clicks are booked on the audio clock (AudioService.startClicks), so they're steady. The flashing
 * beat light follows a JavaScript timer: close enough to see, but the sound is what to trust.
 */
import { useEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { meterName, meterOf, parseTimeSignature } from '../../../engine/rhythm';
import { metronomeClicks } from '../../../io/audio/scheduler';
import { Button } from '../Button';
import styles from './Rhythm.module.css';

const METERS = ['2/4', '3/4', '4/4', '2/2', '6/8', '9/8', '12/8'];
const TEMPO_RANGE = [40, 208] as const;

export function Metronome({ time = '4/4', bpm: initialBpm = 80 }: { time?: string; bpm?: number }) {
  const { audio } = useServices();
  const [meterText, setMeterText] = useState(time);
  const [bpm, setBpm] = useState(initialBpm);
  const [divisions, setDivisions] = useState(false);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const stopRef = useRef<(() => void) | null>(null);
  const meter = meterOf(parseTimeSignature(meterText));
  const beatsPerBar = meter?.beatsPerBar ?? 4;
  const perBeat = divisions ? (meter?.kind === 'compound' ? 3 : 2) : 1;

  // (Re)start when running and a setting changes; stop on unmount.
  useEffect(() => {
    if (!running) return;
    stopRef.current = audio.startClicks(metronomeClicks(bpm, beatsPerBar, perBeat));
    let i = 0;
    const light = globalThis.setInterval(() => {
      i = (i + 1) % beatsPerBar;
      setBeat(i);
    }, 60_000 / bpm);
    return () => {
      stopRef.current?.();
      globalThis.clearInterval(light);
    };
  }, [audio, running, bpm, beatsPerBar, perBeat]);

  return (
    <section className={styles.metronome} aria-label="Metronome">
      <div className={styles.controls}>
        <label>
          Time signature{' '}
          <select
            value={meterText}
            onChange={(e) => {
              setMeterText(e.target.value);
            }}
          >
            {METERS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tempo{' '}
          <input
            type="range"
            min={TEMPO_RANGE[0]}
            max={TEMPO_RANGE[1]}
            value={bpm}
            onChange={(e) => {
              setBpm(Number(e.target.value));
            }}
          />{' '}
          <output>{bpm} bpm</output>
        </label>
        <label>
          <input
            type="checkbox"
            checked={divisions}
            onChange={(e) => {
              setDivisions(e.target.checked);
            }}
          />{' '}
          Click the divisions too
        </label>
        <Button
          variant="primary"
          pressed={running}
          onClick={() => {
            setBeat(0);
            setRunning((r) => !r);
          }}
        >
          {running ? 'Stop' : 'Start'}
        </Button>
      </div>
      <p className={styles.meter}>
        {meter
          ? `${meterName(meter)}: ${String(beatsPerBar)} beats a bar, each divided in ${meter.kind === 'compound' ? 'three' : 'two'}.`
          : ''}
      </p>
      <div className={styles.lights} aria-hidden="true">
        {Array.from({ length: beatsPerBar }, (_, i) => (
          <span
            key={i}
            className={styles.light}
            data-on={running && i === beat ? 'true' : undefined}
            data-first={i === 0 ? 'true' : undefined}
          />
        ))}
      </div>
    </section>
  );
}
