/**
 * Runs a drill session in React: wraps the pure session functions (exercises/framework/session.ts),
 * times each answer and plays question audio. All checking happens in the generator.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  answerQuestion,
  nextQuestion,
  type SessionPlan,
  type SessionState,
  startSession,
} from '../../../exercises/framework/session';
import type { Answer, PlaySteps } from '../../../exercises/framework/types';
import { useInputStore } from '../../../state/inputStore';

/** Melodic steps a bit quicker than chords, which need time to ring. */
export function stepSeconds(steps: PlaySteps): number {
  return steps.some((s) => s.length > 1) ? 1.6 : 0.9;
}

export function useDrillSession(plan: SessionPlan) {
  const { audio } = useServices();
  const [state, setState] = useState<SessionState>(() => startSession(plan));
  const shownAt = useRef(0);
  const audioStatus = useInputStore((s) => s.audioStatus);
  const canAutoPlay =
    audioStatus === 'sampler' || audioStatus === 'synth-fallback' || audioStatus === 'loading';

  const play = useCallback(
    (steps: PlaySteps | undefined) => {
      if (steps && steps.length > 0) audio.playSteps(steps, stepSeconds(steps));
    },
    [audio],
  );

  // A new question: restart the clock and play its sound (hear mode) if audio is already running.
  const autoPlay = useRef(canAutoPlay);
  useLayoutEffect(() => {
    autoPlay.current = canAutoPlay;
  });
  const question = state.current;
  useEffect(() => {
    shownAt.current = performance.now();
    if (question.mode === 'hear' && autoPlay.current) play(question.prompt.audio);
  }, [question, play]);

  const answer = useCallback((a: Answer) => {
    const ms = performance.now() - shownAt.current;
    setState((s) => answerQuestion(s, a, ms));
  }, []);

  const next = useCallback(() => {
    setState((s) => nextQuestion(s));
  }, []);

  return { state, answer, next, play };
}
