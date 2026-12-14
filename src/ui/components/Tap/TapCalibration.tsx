/**
 * Settings → Tap timing (M5b, PLAN §5 "latency calibration"): tap along to 16 clicks; the median offset of
 * the taps from the clicks after the first bar is the latency the rhythm drills take off every tap. It
 * covers everything between a click being played and a tap arriving: audio output (Bluetooth headphones
 * add a lot), the keyboard or MIDI device, and the tapper's own habit of tapping early or late.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { estimateLatency, type LatencyEstimate } from '../../../engine/tapTiming';
import type { Click } from '../../../engine/rhythmPlayback';
import { useSettingsStore } from '../../../state/settingsStore';
import { Button } from '../Button';
import { useTapRun } from './useTapRun';
import pageStyles from '../../../pages/Page.module.css';
import styles from './Tap.module.css';

const BEAT = 0.6; // 100 bpm
const CLICKS: Click[] = Array.from({ length: 16 }, (_, i) => ({
  at: i * BEAT,
  level: i % 4 === 0 ? 'bar' : 'beat',
}));
/** The first bar is for finding the beat: not measured. */
const SKIP = 4;
/** Taps this uneven (median distance from the offset) make a shaky estimate. */
const SHAKY_MS = 35;

export function TapCalibration() {
  const latency = useSettingsStore((s) => s.tapLatencyMs);
  const set = useSettingsStore((s) => s.set);
  const [result, setResult] = useState<{ estimate: LatencyEstimate | null; taps: number } | null>(
    null,
  );
  const [active, setActive] = useState(false);
  const { phase, taps, error, start, cancel } = useTapRun(
    { clicks: CLICKS, countIn: 0, length: CLICKS.length * BEAT, ignoreBefore: -BEAT / 2 },
    (times) => {
      setActive(false);
      setResult({
        estimate: estimateLatency(
          CLICKS.map((c) => c.at),
          times,
          BEAT,
          SKIP,
        ),
        taps: times.length,
      });
    },
    { enabled: active },
  );

  // Arriving from a drill's "Calibrate tap timing" link.
  const section = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#tap-timing') section.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  const estimate = result?.estimate;
  return (
    <section
      ref={section}
      id="tap-timing"
      className={pageStyles.card}
      aria-labelledby="tap-timing-h"
    >
      <h2 id="tap-timing-h">Tap timing</h2>
      <p className={pageStyles.muted}>
        Rhythm drills time your taps against the beat. Sound takes a moment to reach you (Bluetooth
        headphones add a lot) and taps a moment to arrive, so measure it once per setup: tap along
        to 16 clicks on Space or any key. The first bar isn’t measured.
      </p>
      <p>
        {latency === null
          ? 'Not calibrated: taps are taken as they arrive.'
          : `Calibrated: ${String(Math.round(latency))} ms is taken off every tap.`}
      </p>
      {active ? (
        <div
          className={styles.pad}
          data-phase={phase === 'idle' ? 'idle' : 'tapping'}
          aria-live="polite"
        >
          <span className={styles.padText}>
            {phase === 'idle'
              ? 'Press Space or a key to start the clicks.'
              : `Tap along with the clicks… ${String(taps)} ${taps === 1 ? 'tap' : 'taps'}`}
          </span>
          {phase !== 'idle' && <span key={taps} className={styles.pulse} aria-hidden="true" />}
        </div>
      ) : null}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={pageStyles.row}>
        {active ? (
          <Button
            onClick={() => {
              cancel();
              setActive(false);
            }}
          >
            Cancel
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setResult(null);
              setActive(true);
              start();
            }}
          >
            {latency === null ? 'Calibrate' : 'Calibrate again'}
          </Button>
        )}
        {latency !== null && !active && (
          <Button
            onClick={() => {
              set({ tapLatencyMs: null });
            }}
          >
            Reset
          </Button>
        )}
      </div>
      {result && !active && (
        <div role="status">
          {estimate ? (
            <>
              <p className={estimate.spreadMs > SHAKY_MS ? pageStyles.bad : pageStyles.ok}>
                Your taps landed {String(Math.abs(Math.round(estimate.offsetMs)))} ms{' '}
                {estimate.offsetMs >= 0 ? 'after' : 'before'} the clicks (give or take{' '}
                {String(Math.round(estimate.spreadMs))} ms, from {String(estimate.count)} taps).
                {estimate.spreadMs > SHAKY_MS
                  ? ' That’s quite uneven: try again, tapping as steadily as you can.'
                  : ''}
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  set({ tapLatencyMs: Math.round(estimate.offsetMs) });
                  setResult(null);
                }}
              >
                Use {String(Math.round(estimate.offsetMs))} ms
              </Button>
            </>
          ) : (
            <p className={pageStyles.bad}>
              Not enough taps lined up with the clicks ({String(result.taps)} heard). Try again,
              tapping once on every click.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
