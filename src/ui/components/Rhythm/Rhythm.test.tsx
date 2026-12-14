import { act, fireEvent, render, screen } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { parseRhythm, parseTimeSignature } from '../../../engine/rhythm';
import { renderedModels } from '../../../test/fakeStaffRenderer';
import { testServices } from '../../../test/renderApp';
import { RhythmExample } from '../Lesson/RhythmExample';
import { describeStaff } from '../Staff/describeStaff';
import { Metronome } from './Metronome';

function setup(ui: React.ReactNode) {
  const services = testServices('none');
  const playTimed = vi.spyOn(services.audio, 'playTimed').mockReturnValue(() => undefined);
  const stop = vi.fn();
  const startClicks = vi.spyOn(services.audio, 'startClicks').mockReturnValue(stop);
  render(<ServicesProvider services={services}>{ui}</ServicesProvider>);
  return { playTimed, startClicks, stop };
}

describe('rhythm staffs', () => {
  it('describes a rhythm for screen readers', () => {
    const columns = parseRhythm('q. 8 r8 8~ 8').map((e) => ({
      notes: [],
      duration: e.duration,
      rest: e.rest,
      tie: e.tie,
    }));
    expect(
      describeStaff({
        clef: 'treble',
        columns,
        rhythm: { timeSignature: parseTimeSignature('6/8'), rhythmOnly: true },
      }),
    ).toBe(
      'Rhythm in 6/8: dotted quarter note, eighth note, eighth rest, eighth note tied to, eighth note',
    );
  });
});

describe('RhythmExample', () => {
  it('draws the rhythm on a one-line staff and plays it after a count-in', async () => {
    const { playTimed } = setup(
      <RhythmExample rhythm="q q h" time="4/4" bpm={120} caption="Quarters" />,
    );
    const staff = screen.getByRole('img', { name: /^Quarters \(4\/4: quarter note/ });
    await act(async () => {
      await Promise.resolve();
    });
    const model = renderedModels.get(staff.querySelector('div') as HTMLElement);
    expect(model?.rhythm).toMatchObject({ rhythmOnly: true, timeSignature: { beats: 4, unit: 4 } });
    fireEvent.click(screen.getByRole('button', { name: 'Play: Quarters' }));
    const [notes, clicks] = playTimed.mock.calls[0] ?? [];
    expect(notes?.map((n) => n.start)).toEqual([2, 2.5, 3]);
    expect(clicks).toHaveLength(8);
  });
});

describe('Metronome', () => {
  it('starts and stops clicks, and restarts when the tempo changes', () => {
    const { startClicks, stop } = setup(<Metronome time="6/8" />);
    expect(screen.getByText(/compound duple: 2 beats a bar, each divided in three/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(startClicks).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '100' } });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(startClicks).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(stop).toHaveBeenCalledTimes(2);
  });
});
