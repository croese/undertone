/**
 * Answer by playing a sequence (sight-reading, scales): MIDI keyboard, on-screen piano or computer
 * keys. With one note per step every key press is a step, so legato playing works. With chords, each
 * captured chord is a step (chord capture setting; with latch on, each Submit). Checked once there are
 * enough steps.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatPitch } from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { Button } from '../Button';
import styles from './Drill.module.css';

export function StepsAnswer({
  steps,
  notesPerStep,
  disabled,
  onAnswer,
}: {
  steps: number;
  notesPerStep: number;
  disabled: boolean;
  onAnswer: (steps: number[][]) => void;
}) {
  const { midi } = useServices();
  const [played, setPlayed] = useState<number[][]>([]);
  // Bumped by "Start over": resubscribing starts a fresh collection.
  const [round, setRound] = useState(0);
  const onAnswerRef = useRef(onAnswer);
  useLayoutEffect(() => {
    onAnswerRef.current = onAnswer;
  });

  useEffect(() => {
    if (disabled) return;
    const wanted = notesPerStep === 1 ? 'noteOn' : 'chord';
    let collected: number[][] = [];
    return midi.subscribe((event) => {
      let step: number[];
      if (event.type === 'noteOn' && wanted === 'noteOn') step = [event.midi];
      else if (event.type === 'chord' && wanted === 'chord') step = event.midis;
      else return;
      collected = [...collected, [...step].sort((a, b) => a - b)];
      setPlayed(collected);
      if (collected.length >= steps) {
        const answer = collected;
        collected = [];
        onAnswerRef.current(answer);
      }
    });
  }, [midi, steps, notesPerStep, disabled, round]);

  const what = notesPerStep === 1 ? 'notes' : 'chords';
  return (
    <div className={styles.play}>
      <p className={styles.playStatus} aria-live="polite">
        {played.length === 0
          ? `Play the ${steps} ${steps === 1 ? what.slice(0, -1) : what} on your keyboard or the piano below.`
          : `Heard: ${played.map((s) => spellNotes(s).map(formatPitch).join('+')).join(' · ')} (${played.length} of ${steps})`}
      </p>
      {!disabled && played.length > 0 && (
        <Button
          onClick={() => {
            setPlayed([]);
            setRound((r) => r + 1);
          }}
        >
          Start over
        </Button>
      )}
    </div>
  );
}
