/**
 * Answer by tapping a rhythm (M5b): Start (or Space, or any piano key) plays a count-in bar of clicks, then
 * taps on Space or any piano key are collected until the rhythm's time is up. Taps are sent with the
 * calibrated latency taken off (Settings → Tap timing).
 */
import { Link } from 'react-router';
import type { AnswerSpec } from '../../../exercises/framework/types';
import { useSettingsStore } from '../../../state/settingsStore';
import { Button } from '../Button';
import { useTapRun } from '../Tap/useTapRun';
import styles from '../Tap/Tap.module.css';

type TapSpec = Extract<AnswerSpec, { kind: 'taps' }>;

export function TapAnswer({
  spec,
  disabled,
  onAnswer,
}: {
  spec: TapSpec;
  disabled: boolean;
  onAnswer: (times: number[]) => void;
}) {
  const latencyMs = useSettingsStore((s) => s.tapLatencyMs);
  const { phase, taps, error, start, cancel } = useTapRun(
    // Taps half a beat before the rhythm still count (they're early); earlier ones were along with the count-in.
    { ...spec, ignoreBefore: -spec.beatSeconds / 2 },
    (times) => {
      onAnswer(times.map((t) => t - (latencyMs ?? 0) / 1000));
    },
    { enabled: !disabled },
  );
  if (disabled) return null;
  const words: Record<typeof phase, string> = {
    idle: 'Press Space, a piano key or Start. A bar of clicks counts you in; then tap each note on Space or any key.',
    countIn: 'Count-in… start on the next bar.',
    tapping: `Tap! ${String(taps)} ${taps === 1 ? 'tap' : 'taps'}`,
  };
  return (
    <div className={styles.answer}>
      <div className={styles.pad} data-phase={phase} aria-live="polite">
        <span className={styles.padText}>{words[phase]}</span>
        {phase === 'tapping' && <span key={taps} className={styles.pulse} aria-hidden="true" />}
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.row}>
        {phase === 'idle' ? (
          <Button variant="primary" onClick={start}>
            Start <kbd>Space</kbd>
          </Button>
        ) : (
          <Button onClick={cancel}>Start over</Button>
        )}
        <span className={styles.note}>
          {latencyMs === null ? (
            <>
              Taps feel late or early? <Link to="/settings#tap-timing">Calibrate tap timing</Link>.
            </>
          ) : (
            <>
              Tap timing calibrated ({Math.round(latencyMs)} ms).{' '}
              <Link to="/settings#tap-timing">Recalibrate</Link>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
