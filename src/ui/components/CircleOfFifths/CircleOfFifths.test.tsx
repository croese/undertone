import { fireEvent, render, screen } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { key, type KeyContext, keyId } from '../../../engine/key';
import { testServices } from '../../../test/renderApp';
import { CircleOfFifths } from './CircleOfFifths';

function setup(value = key('D', 'major')) {
  const services = testServices('none');
  const playSteps = vi.spyOn(services.audio, 'playSteps').mockReturnValue(() => undefined);
  const onSelect = vi.fn<(k: KeyContext) => void>();
  render(
    <ServicesProvider services={services}>
      <CircleOfFifths value={value} onSelect={onSelect} />
    </ServicesProvider>,
  );
  return { onSelect, playSteps };
}

describe('CircleOfFifths', () => {
  it('shows 12 major and 12 minor keys, with the current one pressed and described', () => {
    setup();
    const group = screen.getByRole('group', { name: 'Circle of fifths' });
    expect(group.querySelectorAll('button')).toHaveLength(24);
    expect(screen.getByRole('button', { name: 'D major, 2 sharps: F♯ C♯' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'b minor, 2 sharps: F♯ C♯' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('2 steps clockwise from C')).toBeInTheDocument();
  });

  it('chooses a key and plays its tonic chord; two-name keys pick the simpler spelling', () => {
    const { onSelect, playSteps } = setup(key('C', 'major'));
    expect(screen.getByText('The top of the circle')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^E♭ major/ }));
    expect(keyId(onSelect.mock.calls[0]?.[0] ?? key('C', 'major'))).toBe('E♭-major');
    expect(playSteps).toHaveBeenCalledWith([expect.any(Array)], 1.4);
    expect(screen.getByText('C♯/D♭')).toBeInTheDocument();
    fireEvent.click(screen.getByText('C♯/D♭'));
    expect(keyId(onSelect.mock.calls[1]?.[0] ?? key('C', 'major'))).toBe('D♭-major');
    fireEvent.click(screen.getByText('g♯/a♭'));
    expect(keyId(onSelect.mock.calls[2]?.[0] ?? key('C', 'major'))).toBe('G♯-minor');
  });

  it('marks a key chosen by its other spelling', () => {
    setup(key('Gb', 'major'));
    expect(screen.getByText('F♯/G♭')).toHaveAttribute('aria-pressed', 'true');
  });
});
