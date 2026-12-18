import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../../app/ServicesProvider';
import type { Services } from '../../../app/wiring';
import { drillById } from '../../../exercises/drills';
import { testServices } from '../../../test/renderApp';
import { useDrillSession } from './useDrillSession';

/** Audio that records what it was asked to play and when it was stopped. */
function stubAudio() {
  const stops: ReturnType<typeof vi.fn>[] = [];
  const starts: ((originMs: number) => void)[] = [];
  const audio = {
    playTimed: vi.fn((_n: unknown, _c: unknown, opts?: { onStart?: (ms: number) => void }) => {
      if (opts?.onStart) starts.push(opts.onStart);
      const stop = vi.fn();
      stops.push(stop);
      return stop;
    }),
    playSteps: vi.fn(() => {
      const stop = vi.fn();
      stops.push(stop);
      return stop;
    }),
  };
  return { audio, stops, starts };
}

describe('useDrillSession', () => {
  it('on Next, stops the sound and clears what was playing, in read mode too (PR 21)', () => {
    const drill = drillById('form.pop');
    if (!drill) throw new Error('no form.pop drill');
    const { audio, stops, starts } = stubAudio();
    const services = { ...testServices(), audio } as unknown as Services;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ServicesProvider services={services}>{children}</ServicesProvider>
    );
    const { result } = renderHook(
      () => useDrillSession({ drill, tier: 0, mode: 'read', length: 3, seed: 1 }),
      { wrapper },
    );
    // Read mode plays nothing by itself; play the question's sound.
    expect(audio.playTimed).not.toHaveBeenCalled();
    const timed = result.current.state.current.prompt.timed;
    act(() => {
      result.current.play(undefined, undefined, timed);
    });
    act(() => {
      starts[0]?.(1000);
    });
    expect(result.current.playing).toEqual({ origin: 1000, source: 'prompt' });

    const answer = drill.generator.solve(result.current.state.current);
    act(() => {
      result.current.answer(answer);
    });
    act(() => {
      result.current.next();
    });
    expect(stops[0]).toHaveBeenCalled();
    expect(result.current.playing).toBeNull();
    // A late start from the stopped sound changes nothing.
    act(() => {
      starts[0]?.(2000);
    });
    expect(result.current.playing).toBeNull();
    // Nothing plays for the new question until asked.
    expect(audio.playTimed).toHaveBeenCalledTimes(1);
  });
});
