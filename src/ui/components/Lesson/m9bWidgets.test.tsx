// The M9b lesson widgets: chord-scales, scales, block chords, planing, stacks and polychords.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { testServices } from '../../../test/renderApp';
import { BebopBlocks } from './BebopBlocks';
import { ChordScaleExplorer } from './ChordScaleExplorer';
import { JazzScales } from './JazzScales';
import { JazzVoicings } from './JazzVoicings';
import { Planing } from './Planing';
import { PolychordBuilder } from './PolychordBuilder';
import { StackBuilder } from './StackBuilder';

const show = (ui: ReactNode) =>
  render(<ServicesProvider services={testServices('none')}>{ui}</ServicesProvider>);

it('ChordScaleExplorer fills the gaps and offers the scales, the book’s first', async () => {
  const user = userEvent.setup();
  show(<ChordScaleExplorer start="GΔ7(♯11)" />);
  expect(screen.getByText(/Gaps to fill/)).toHaveTextContent('G to B: A; D to F♯: E.');
  await user.click(screen.getByRole('button', { name: 'G7' }));
  const usual = screen.getByRole('group', { name: 'Scales that fit' });
  expect(within(usual).getAllByRole('button')).toHaveLength(1);
  const also = screen.getByRole('group', { name: 'Also possible' });
  await user.click(within(also).getByRole('button', { name: 'G Lydian-Dominant' }));
  expect(screen.getByText(/Labels: 1, \(2\), 3, \(♯4\), 5, \(6\), ♭7, 1/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Gm7' }));
  await user.clear(screen.getByRole('textbox'));
  await user.type(screen.getByRole('textbox'), 'C13(#11)');
  expect(screen.getByText(/No gaps to fill/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Cm7' }));
  // Never a major 3rd in a minor chord's scale.
  expect(screen.getByText(/Gaps to fill/)).toHaveTextContent('E♭ to G: F;');
  await user.click(screen.getByRole('button', { name: 'C7' }));
  expect(screen.getByText(/Gaps to fill/)).toHaveTextContent(
    'C to E: D, or D♭ and E♭; E to G: F, or F♯; G to B♭: A♭, or A.',
  );
  expect(
    within(screen.getByRole('group', { name: 'Also possible' })).getByRole('button', {
      name: 'C octatonic (half–whole)',
    }),
  ).toBeInTheDocument();
});

it('JazzScales numbers each note against the major scale', async () => {
  const user = userEvent.setup();
  show(<JazzScales types="blues|altered" tonic="C" />);
  expect(screen.getByText(/Labels: 1, ♭3, 4, ♭5, 5, ♭7, 1/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'diminished-whole tone' }));
  expect(screen.getByRole('status')).toHaveTextContent('“altered”');
});

it('BebopBlocks alternates two chords', () => {
  show(<BebopBlocks keySig="C-minor" />);
  expect(screen.getByText(/1 = Cm6, 2 = B°7, ♭3 = Cm6, 4 = B°7/)).toBeInTheDocument();
});

it('Planing keeps one type exactly, or changes types in the key', async () => {
  const user = userEvent.setup();
  show(<Planing shape="ninth" />);
  expect(screen.getByText(/Labels: G9, A9, B♭9, A9, G9, F9, G9/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Within the key' }));
  expect(screen.getByText(/Labels: G9, Am9, Bm7\(♭5,♭9\)/)).toBeInTheDocument();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Chords' }), 'Triads');
  expect(screen.getByText(/Labels: G, Am, B°|Labels: G, Am, Bdim/)).toBeInTheDocument();
});

it('StackBuilder names the stack', async () => {
  const user = userEvent.setup();
  show(<StackBuilder />);
  expect(screen.getByRole('status')).toHaveTextContent('Quartal: D G C F');
  await user.click(screen.getByRole('button', { name: '2nds' }));
  expect(screen.getByRole('status')).toHaveTextContent('Secundal: D E F G');
});

it('PolychordBuilder writes one chord over the other', async () => {
  const user = userEvent.setup();
  show(<PolychordBuilder />);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Upper chord type' }), 'minor');
  expect(screen.getByRole('status')).toHaveTextContent('Dm over C: D F A above C E G.');
});

it('JazzVoicings shows the blues on three lines', () => {
  show(<JazzVoicings progression="blues" voicing="close" />);
  expect(screen.getAllByText(/^Labels:/)).toHaveLength(3);
});
