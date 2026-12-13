/**
 * Answer by playing notes: MIDI keyboard, on-screen piano or computer keys. Notes from every captured
 * chord (or single note) add up until there are enough, then the answer is checked. So an interval can
 * be played as two notes together or one after the other.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatPitch } from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { Button } from '../Button';
import styles from './Drill.module.css';

export function PlayAnswer({
  count,
  disabled,
  onAnswer,
}: {
  count: number;
  disabled: boolean;
  onAnswer: (midis: number[]) => void;
}) {
  const { midi } = useServices();
  const [notes, setNotes] = useState<number[]>([]);
  // Bumped by "Start over": resubscribing starts a fresh collection.
  const [round, setRound] = useState(0);
  const onAnswerRef = useRef(onAnswer);
  useLayoutEffect(() => {
    onAnswerRef.current = onAnswer;
  });

  useEffect(() => {
    if (disabled) return;
    let collected: number[] = [];
    return midi.subscribe((event) => {
      if (event.type !== 'chord') return;
      collected = [...new Set([...collected, ...event.midis])].sort((a, b) => a - b);
      if (collected.length >= count) {
        const answer = collected;
        collected = [];
        setNotes(answer);
        onAnswerRef.current(answer);
      } else {
        setNotes(collected);
      }
    });
  }, [midi, count, disabled, round]);

  const names = spellNotes(notes).map(formatPitch).join(' ');
  return (
    <div className={styles.play}>
      <p className={styles.playStatus} aria-live="polite">
        {notes.length === 0
          ? count === 1
            ? 'Waiting for 1 note: play it on your keyboard or the piano below.'
            : `Waiting for ${count} notes: play them on your keyboard or the piano below.`
          : `Heard: ${names} (${notes.length} of ${count})`}
      </p>
      {!disabled && notes.length > 0 && (
        <Button
          onClick={() => {
            setNotes([]);
            setRound((r) => r + 1);
          }}
        >
          Start over
        </Button>
      )}
    </div>
  );
}
