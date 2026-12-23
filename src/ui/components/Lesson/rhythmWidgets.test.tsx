// Rhythms in lessons: pickups, accents and swing, the conducting patterns and a rest of several bars.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { valueTicks } from '../../../engine/rhythm';
import { renderedModels } from '../../../test/fakeStaffRenderer';
import { testServices } from '../../../test/renderApp';
import { ConductingPatterns } from './ConductingPatterns';
import { MultiBarRest } from './MultiBarRest';
import { RhythmExample } from './RhythmExample';

function setup(ui: ReactNode) {
  const services = testServices('none');
  const playTimed = vi.spyOn(services.audio, 'playTimed').mockReturnValue(() => undefined);
  render(<ServicesProvider services={services}>{ui}</ServicesProvider>);
  return playTimed;
}

async function drawn(label: RegExp) {
  const canvas = screen.getByRole('img', { name: label }).querySelector('div') as HTMLElement;
  await waitFor(() => {
    expect(renderedModels.has(canvas)).toBe(true);
  });
  return renderedModels.get(canvas);
}

describe('rhythm examples', () => {
  it('draws and plays a pickup, after a count-in that leads into it', async () => {
    const playTimed = setup(
      <RhythmExample rhythm="q q q q" time="3/4" pickup="q" bpm={60} caption="A pickup." />,
    );
    expect((await drawn(/^A pickup\./))?.rhythm?.pickup).toBe(valueTicks('q'));
    await userEvent.click(screen.getByRole('button', { name: /Play/ }));
    expect(playTimed.mock.calls[0]?.[0].map((n) => n.start)).toEqual([5, 6, 7, 8]);
  });

  it('draws accents and the word Swing, and plays both', async () => {
    const playTimed = setup(
      <RhythmExample rhythm="8 8 q" time="2/4" accents="1" swing bpm={60} caption="Swung." />,
    );
    const markings = (await drawn(/^Swung\./))?.rhythm?.markings;
    expect(markings).toBe('tempo=Swing 1:accent');
    await userEvent.click(screen.getByRole('button', { name: /Play/ }));
    const [first, second] = playTimed.mock.calls[0]?.[0] ?? [];
    expect((second?.start ?? 0) - (first?.start ?? 0)).toBeCloseTo(2 / 3);
    expect(second?.velocity ?? 0).toBeGreaterThan(first?.velocity ?? 0);
  });
});

it('describes each conducting pattern in words', () => {
  setup(<ConductingPatterns caption="Conducting." />);
  expect(screen.getAllByRole('img').map((i) => i.getAttribute('aria-label'))).toEqual([
    'Two beats: down, then up.',
    'Three beats: down, out to the right, then up.',
    'Four beats: down, in to the left, out to the right, then up.',
  ]);
});

it('draws several silent bars as one rest', async () => {
  setup(<MultiBarRest bars="8" caption="Rest for eight bars." />);
  expect((await drawn(/^Rest for eight bars/))?.rhythm?.restBars).toBe(8);
});
