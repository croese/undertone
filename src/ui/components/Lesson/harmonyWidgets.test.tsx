// The M6a lesson widgets: harmonic flowchart, figures ↔ inversions, tonicization.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { testServices } from '../../../test/renderApp';
import { FigureConverter } from './FigureConverter';
import { HarmonicFlowchart } from './HarmonicFlowchart';
import { TonicizationVisualizer } from './TonicizationVisualizer';

const withServices = (ui: ReactNode) =>
  render(<ServicesProvider services={testServices('none')}>{ui}</ServicesProvider>);

describe('HarmonicFlowchart', () => {
  it('dims the chords against the flow after each choice, and explains a step against it', async () => {
    const user = userEvent.setup();
    withServices(<HarmonicFlowchart keySig="C-major" />);
    const pd = within(screen.getByRole('group', { name: 'pre-dominant' }));
    const d = within(screen.getByRole('group', { name: 'dominant' }));
    await user.click(screen.getByRole('button', { name: 'I' }));
    await user.click(pd.getByRole('button', { name: 'ii' }));
    // After ii: V or vii°; IV and vi are against the flow.
    expect(d.getByRole('button', { name: 'V' })).toBeInTheDocument();
    expect(pd.getByRole('button', { name: 'IV (against the flow)' })).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'V' }));
    await user.click(pd.getByRole('button', { name: 'IV (against the flow)' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'I – ii – V – IV. V → IV goes against the usual flow (dominant → pre-dominant).',
    );
  });

  it('puts the subtonic VII with the tonic prolongations in minor, leading to III', async () => {
    const user = userEvent.setup();
    withServices(<HarmonicFlowchart keySig="A-minor" />);
    const tp = within(screen.getByRole('group', { name: 'tonic prolongation' }));
    await user.click(tp.getByRole('button', { name: 'VII' }));
    expect(tp.getByRole('button', { name: 'III' })).toBeInTheDocument();
    expect(tp.getByRole('button', { name: 'VI (against the flow)' })).toBeInTheDocument();
  });
});

describe('FigureConverter', () => {
  it('shows the bass, the full intervals and the written figures of each inversion', async () => {
    const user = userEvent.setup();
    withServices(<FigureConverter keySig="A-minor" sevenths="true" />);
    await user.click(screen.getByRole('button', { name: '4/3 · second inversion' }));
    const facts = screen.getAllByRole('definition')[0]?.closest('dl');
    expect(facts).toHaveTextContent('In the bassB, the 5th');
    expect(facts).toHaveTextContent('Intervals above the bass6/4/3');
    // V⁴₃ in A minor: the G♯ is a 6th above B, so the 6 gets its sharp.
    expect(facts).toHaveTextContent('Figures as written♯6/4/3');
    await user.click(screen.getByRole('button', { name: 'Triads' }));
    expect(screen.getByRole('button', { name: '6/4 · second inversion' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('TonicizationVisualizer', () => {
  it('builds V7/V step by step and names the note from outside the key', async () => {
    const user = userEvent.setup();
    withServices(<TonicizationVisualizer keySig="C-major" />);
    await user.click(screen.getByRole('button', { name: 'V (G)' }));
    const steps = screen.getByRole('list', { name: "How it's built" });
    expect(steps).toHaveTextContent('In C major, G is V.');
    expect(steps).toHaveTextContent('D7: V7 in G major.');
    expect(steps).toHaveTextContent('D7 is V7/V');
    expect(steps).toHaveTextContent('From outside C major: F♯ (7̂ of G major).');

    await user.click(screen.getByRole('button', { name: /fully diminished/ }));
    await user.click(screen.getByRole('button', { name: 'ii (Dm)' }));
    expect(steps).toHaveTextContent('C♯°7 is vii°7/ii');
    expect(steps).toHaveTextContent('C♯ (7̂ of d minor), B♭ (6̂ of d minor)');
  });

  it('offers only targets whose secondary chord is not already diatonic', () => {
    withServices(<TonicizationVisualizer keySig="A-minor" types="V7" />);
    const group = within(screen.getByRole('group', { name: 'Chord to tonicize' }));
    // V7/III would be the diatonic VII7.
    expect(group.queryByRole('button', { name: /^III/ })).toBeNull();
    expect(group.getByRole('button', { name: 'iv (Dm)' })).toBeInTheDocument();
  });
});
