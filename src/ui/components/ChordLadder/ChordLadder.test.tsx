import { fireEvent, render, screen, within } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { key } from '../../../engine/key';
import { testServices } from '../../../test/renderApp';
import { ChordLadder } from './ChordLadder';

function setup(k = key('D', 'major')) {
  const services = testServices('none');
  const playSteps = vi.spyOn(services.audio, 'playSteps').mockReturnValue(() => undefined);
  render(
    <ServicesProvider services={services}>
      <ChordLadder keyContext={k} />
    </ServicesProvider>,
  );
  return { playSteps };
}

describe('ChordLadder', () => {
  it('lists the diatonic triads from vii° down to I, and plays one when chosen', () => {
    const { playSteps } = setup();
    const rungs = within(screen.getByRole('list', { name: 'Chords in D major' })).getAllByRole(
      'button',
    );
    expect(rungs).toHaveLength(7);
    expect(rungs[0]).toHaveAccessibleName('vii°: C♯°, diminished triad, C♯ E G. Play');
    expect(rungs[6]).toHaveAccessibleName('I: D, major triad, D F♯ A. Play');
    expect(rungs[2]).toHaveTextContent('dominant');
    fireEvent.click(rungs[2] as HTMLElement);
    expect(playSteps).toHaveBeenCalledWith([expect.arrayContaining([expect.any(Number)])], 1.6);
  });

  it('switches to seventh chords, and uses the raised leading tone in minor', () => {
    setup(key('C', 'minor'));
    fireEvent.click(screen.getByRole('button', { name: 'Seventh chords' }));
    const rungs = within(screen.getByRole('list', { name: 'Chords in c minor' })).getAllByRole(
      'button',
    );
    expect(rungs[0]).toHaveAccessibleName('vii°7: B°7, fully diminished seventh, B D F A♭. Play');
    expect(rungs[2]).toHaveAccessibleName('V7: G7, dominant seventh (major-minor), G B D F. Play');
    expect(
      screen.getByRole('img', { name: /^Diatonic seventh chords in c minor/ }),
    ).toBeInTheDocument();
  });
});
