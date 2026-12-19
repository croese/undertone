// The M9a lesson widgets: the chord-symbol parser and the guide-tone voicer.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { key } from '../../../engine/key';
import { nameNotes } from '../../../engine/namer';
import { testServices } from '../../../test/renderApp';
import { NamerReadout } from '../LiveNamer/NamerReadout';
import { JazzChordExplorer } from './JazzChordExplorer';
import { JazzChords } from './JazzChords';
import { JazzVoicings } from './JazzVoicings';

const withServices = (ui: ReactNode) =>
  render(<ServicesProvider services={testServices('none')}>{ui}</ServicesProvider>);

describe('JazzChordExplorer', () => {
  it('reads a typed symbol, shows its notes, and says why it can’t read one', async () => {
    const user = userEvent.setup();
    withServices(<JazzChordExplorer start="C9" />);
    const box = screen.getByRole('textbox', { name: 'Symbol' });
    await user.clear(box);
    await user.type(box, 'Bb7#9');
    expect(screen.getByRole('status')).toHaveTextContent('Read as B♭7(♯9).');
    const table = screen.getByRole('table', { name: 'The notes of B♭7(♯9)' });
    expect(within(table).getByText('D♭ (strictly C♯)')).toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'G7alt');
    expect(screen.getByRole('status')).toHaveTextContent(/which 5th and 9th are altered/);
    expect(box).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the root when you pick another type', async () => {
    const user = userEvent.setup();
    withServices(<JazzChordExplorer start="F9" families="dominant" />);
    expect(screen.queryByRole('group', { name: 'Sus chords' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'F9(♯11)' }));
    expect(screen.getByRole('textbox', { name: 'Symbol' })).toHaveValue('F9(♯11)');
  });
});

describe('JazzVoicings', () => {
  it('voices the progression in each style, key and progression', async () => {
    const user = userEvent.setup();
    withServices(<JazzVoicings keySig="F-major" />);
    expect(screen.getByText(/Gm7 7 ♭3|Labels: Gm7/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText(/Labels: Gm9/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start with the 3rd lower' }));
    expect(screen.getByRole('button', { name: 'Start with the 3rd lower' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Progression' }), 'minor ii–V–i');
    expect(screen.getByText(/Labels: Dm9\(♭5\).*G7\(♯9,♯5\).*Cm6\/9/)).toBeInTheDocument();
  });
});

describe('JazzChords', () => {
  it('describes every chord in words', () => {
    withServices(<JazzChords symbols="C9|C7(♯9)" caption="Two chords" />);
    expect(screen.getByRole('button', { name: 'Play: Two chords' })).toBeInTheDocument();
    expect(screen.getByText(/Labels: C9, C7\(♯9\)/)).toBeInTheDocument();
  });
});

describe('NamerReadout with jazz chords', () => {
  it('shows a 6th chord with its inversion as the other reading', () => {
    const k = key('C', 'major');
    render(
      <NamerReadout result={nameNotes([60, 64, 67, 69], k, { jazz: true })} keyName="C major" />,
    );
    expect(screen.getAllByTestId('chord-symbol')[0]).toHaveTextContent('C6');
    const [first] = screen.getAllByRole('listitem');
    expect(first).toHaveTextContent('Am7/C');
    expect(first).toHaveTextContent('minor seventh, first inversion (3rd in the bass)');
  });
});
