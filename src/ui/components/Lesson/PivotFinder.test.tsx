// The M6c pivot-chord finder.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { testServices } from '../../../test/renderApp';
import { PivotFinder, type PivotFinderProps } from './PivotFinder';

function setup(props: PivotFinderProps) {
  const services = testServices('none');
  render(
    <MemoryRouter>
      <ServicesProvider services={services}>
        <PivotFinder {...props} />
      </ServicesProvider>
    </MemoryRouter>,
  );
  return services;
}

describe('PivotFinder', () => {
  it('lists diatonic pivots first and shows the modulation through the first one', () => {
    setup({ from: 'C-major', to: 'G-major' });
    expect(screen.getByTestId('relation')).toHaveTextContent(
      'G major is the dominant (V) of C major: a closely related key',
    );
    const diatonic = within(screen.getByRole('group', { name: /^Diatonic pivots/ }));
    const first = diatonic.getAllByRole('button')[0];
    expect(first).toHaveTextContent('vi = ii (Am)');
    expect(first).toHaveAttribute('aria-pressed', 'true');
    const facts = screen.getByRole('list', { name: 'The pivot' });
    expect(facts).toHaveTextContent('vi in C major = ii in G major.');
    expect(facts).toHaveTextContent('C: I G: vi=ii V7 I');
    expect(
      screen.getByRole('link', { name: 'Open it in the progression builder' }),
    ).toHaveAttribute(
      'href',
      `/sandbox?tab=progression&text=${encodeURIComponent('C: I G: vi=ii V7 I')}`,
    );
  });

  it('plays a pivot when it is chosen', async () => {
    const user = userEvent.setup();
    const services = setup({ from: 'C-major', to: 'D♭-major' });
    const play = vi.spyOn(services.audio, 'playSteps');
    const enharmonic = within(screen.getByRole('group', { name: /^Enharmonic pivots/ }));
    await user.click(
      enharmonic.getByRole('button', { name: /^Ger\+6 in C major = V7 in D♭ major/ }),
    );
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('list', { name: 'The pivot' })).toHaveTextContent(
      'C: I D♭: Ger+6=V7 I',
    );
    // No diatonic chord is shared by C and D♭ major.
    expect(
      within(screen.getByRole('group', { name: /^Diatonic pivots/ })).getByText('none'),
    ).toBeInTheDocument();
  });

  it('lists only the kinds asked for, and follows the keys', async () => {
    const user = userEvent.setup();
    setup({ from: 'C-major', to: 'A-minor', kinds: 'diatonic' });
    expect(screen.queryByRole('group', { name: /^Enharmonic/ })).toBeNull();
    expect(screen.getByTestId('relation')).toHaveTextContent('the relative minor');
    await user.selectOptions(screen.getByLabelText('To'), 'C-major');
    expect(screen.getByTestId('relation')).toHaveTextContent('Choose two different keys.');
    await user.selectOptions(screen.getByLabelText('To'), 'F-major');
    expect(screen.getByRole('list', { name: 'The pivot' })).toHaveTextContent(/= .* in F major/);
  });
});
