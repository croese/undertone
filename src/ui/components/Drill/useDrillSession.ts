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
import type { Answer, PlaySteps, TimedSound } from '../../../exercises/framework/types';
import { useInputStore } from '../../../state/inputStore';

/** Melodic steps a bit quicker than chords, which need time to ring. */
export function stepSeconds(steps: PlaySteps): number {
  return steps.some((s) => s.length > 1) ? 1.6 : 0.9;
}

/** A cadence that sets up the key moves along; then a short rest before the question. */
const CONTEXT_STEP = 0.75;
const CONTEXT_REST = 0.5;

/** What to play for a prompt, with a length per step: the key's cadence (if any) and the question. */
export function promptSound(
  audio: PlaySteps,
  context: PlaySteps | undefined,
): { steps: PlaySteps; lengths: number[] } {
  const own = stepSeconds(audio);
  if (!context || context.length === 0) return { steps: audio, lengths: audio.map(() => own) };
  if (audio.length === 0) return { steps: context, lengths: context.map(() => CONTEXT_STEP) };
  return {
    steps: [...context, [], ...audio],
    lengths: [...context.map(() => CONTEXT_STEP), CONTEXT_REST, ...audio.map(() => own)],
  };
}

/** Which sound is playing: the question's or the feedback's. */
export type PlaySource = 'prompt' | 'feedback';

export function useDrillSession(plan: SessionPlan) {
  const { audio } = useServices();
  const [state, setState] = useState<SessionState>(() => startSession(plan));
  const shownAt = useRef(0);
  const audioStatus = useInputStore((s) => s.audioStatus);
  const playbackToMidi = useInputStore((s) => s.playbackToMidi);
  // MIDI out needs no click to start, so questions can play straight away there.
  const canAutoPlay =
    playbackToMidi ||
    audioStatus === 'sampler' ||
    audioStatus === 'synth-fallback' ||
    audioStatus === 'loading';

  /**
   * When the timed sound now playing started (performance ms), and whose it is: a timeline (M8b) follows it.
   */
  const [playing, setPlaying] = useState<{ origin: number; source: PlaySource } | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  /** The sound now playing, so a late `onStart` from one already stopped is ignored. */
  const current = useRef<object | null>(null);
  /** Stop the sound and forget when it started, so no timeline follows it any more. */
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    current.current = null;
    setPlaying(null);
  }, []);

  /** Play a sound: timed (rhythms) if given, else the steps after the key's cadence. */
  const play = useCallback(
    (
      steps: PlaySteps | undefined,
      context?: PlaySteps,
      timed?: TimedSound,
      source: PlaySource = 'prompt',
    ) => {
      setPlaying(null);
      const token = {};
      current.current = token;
      if (timed) {
        stopRef.current = audio.playTimed(timed.notes, timed.clicks ?? [], {
          onStart: (origin) => {
            if (current.current === token) setPlaying({ origin, source });
          },
        });
        return;
      }
      if ((!steps || steps.length === 0) && (!context || context.length === 0)) return;
      const sound = promptSound(steps ?? [], context);
      stopRef.current = audio.playSteps(sound.steps, sound.lengths);
    },
    [audio],
  );

  // A new question: restart the clock and play its sound (hear mode, or play mode with a sound to play
  // back) if audio is already running.
  const autoPlay = useRef(canAutoPlay);
  useLayoutEffect(() => {
    autoPlay.current = canAutoPlay;
  });
  const question = state.current;
  useEffect(() => {
    shownAt.current = performance.now();
    const listen = question.mode === 'hear' || question.mode === 'play';
    if (listen && autoPlay.current) {
      play(question.prompt.audio, question.prompt.context, question.prompt.timed);
    }
  }, [question, play]);

  const answer = useCallback((a: Answer) => {
    const ms = performance.now() - shownAt.current;
    setState((s) => answerQuestion(s, a, ms));
  }, []);

  // Next: the old question's sound stops, and its start time with it, so the new question's timeline (read mode
  // plays nothing by itself) doesn't follow the old sound (PR 21 review).
  const next = useCallback(() => {
    stop();
    setState((s) => nextQuestion(s));
  }, [stop]);

  // Leaving the drill stops its sound too.
  useEffect(() => stop, [stop]);

  return { state, answer, next, play, playing };
}
