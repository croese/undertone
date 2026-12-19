// The tone-row tool and the minimalism players (M9d).
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { testServices } from '../../../test/renderApp';
import { PhasePlayer, ProcessPlayer } from '../Lesson/ProcessPlayer';
import { ToneRow } from '../Lesson/ToneRow';
import { ToneRowTool } from './ToneRowTool';

const OP25 = [4, 5, 7, 1, 6, 3, 8, 2, 11, 0, 9, 10];
function show(ui: ReactNode) {
  const services = testServices('none');
  render(<ServicesProvider services={services}>{ui}</ServicesProvider>);
  return services;
}
const form = () => screen.getByTestId('row-form');

describe('tone-row tool', () => {
  it('shows any form, chosen by name or from the matrix', async () => {
    const user = userEvent.setup();
    show(<ToneRowTool start={OP25} />);
    expect(form()).toHaveTextContent('P₄ (prime): 4, 5, 7, 1, 6, 3, 8, 2, 11, 0, 9, 10');
    await user.click(screen.getByRole('button', { name: 'Retrograde inversion' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'number' }), '10');
    expect(form()).toHaveTextContent(
      'RI₁₀ (retrograde inversion): 4, 5, 2, 3, 0, 6, 11, 8, 1, 7, 9, 10',
    );
    const matrix = screen.getByRole('region', { name: 'Matrix, 12 by 12' });
    expect(within(matrix).getAllByRole('button')).toHaveLength(48);
    expect(within(matrix).getByRole('button', { pressed: true })).toHaveTextContent('RI₁₀');
    await user.click(within(matrix).getByRole('button', { name: 'I₄' }));
    expect(form()).toHaveTextContent('I₄ (inversion): 4, 3, 1, 7');
    expect(within(matrix).getAllByRole('cell', { name: '1' })).toHaveLength(12);
    await user.click(screen.getByRole('checkbox', { name: 'Note names' }));
    expect(within(matrix).getAllByRole('cell', { name: 'C♯' })).toHaveLength(12);
  });

  it('reads a typed row, and shows nothing while it isn’t one', async () => {
    const user = userEvent.setup();
    show(<ToneRowTool start={OP25} />);
    const box = screen.getByRole('textbox', { name: 'Row' });
    await user.clear(box);
    await user.type(box, '11 10 2 3 7 6 8 4 5 0 1');
    expect(screen.getByRole('status')).toHaveTextContent('11 of 12 notes. Still to come: 9.');
    expect(screen.queryByTestId('row-form')).not.toBeInTheDocument();
    await user.type(box, ' 9');
    expect(form()).toHaveTextContent('P₁₁');
    expect(screen.getByText(/Every group of 3 is the same set class, 3–3 \(014\)/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Random row' }));
    expect(form()).toHaveTextContent(/^P/);
  });

  it('gives a form with two names once, and reads E in a row’s words', async () => {
    const user = userEvent.setup();
    show(<ToneRowTool start={[9, 6, 7, 8, 4, 5, 11, 10, 2, 1, 0, 3]} />);
    expect(screen.getByText(/^The first six notes of I₁₀ \(also RI₄\) are/)).toBeVisible();
    const box = screen.getByRole('textbox', { name: 'Row' });
    await user.clear(box);
    await user.type(box, '4 5 7 1 6 3 8 2 E 0 9 T');
    expect(screen.getByText(/E is read as 11, beside T for 10/)).toBeVisible();
    expect(screen.queryByText(/prime form/)).not.toBeInTheDocument();
  });

  it('takes a row from the keyboard, each note once', async () => {
    const user = userEvent.setup();
    const { midi } = show(<ToneRowTool start={OP25} />);
    const press = (m: number) => {
      act(() => {
        midi.press(m, 'midi');
        midi.release(m, 'midi');
      });
    };
    await user.click(screen.getByRole('button', { name: 'Play one in' }));
    expect(screen.queryByTestId('row-form')).not.toBeInTheDocument();
    press(60);
    press(64);
    press(72);
    expect(screen.getByRole('status')).toHaveTextContent(
      '2 of 12: 0, 4. 0 (C) is already in the row.',
    );
    for (const pc of [3, 8, 7, 10, 2, 11, 9, 1, 6, 5]) press(48 + pc);
    expect(form()).toHaveTextContent('P₀ (prime): 0, 4, 3, 8, 7, 10, 2, 11, 9, 1, 6, 5');
    expect(screen.getByRole('button', { name: 'Play one in' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('refuses a lesson’s bad row', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => show(<ToneRow row="0 1 2" />)).toThrow(/ToneRow/);
    quiet.mockRestore();
  });
});

describe('minimalism players', () => {
  it('lists a process’s versions', async () => {
    const user = userEvent.setup();
    show(<ProcessPlayer pattern="E4 G4 A4" kinds="additive|rotation" />);
    const versions = () =>
      within(screen.getByRole('list', { name: 'Versions' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent);
    expect(versions()).toEqual(['1E', '2EG', '3EGA']);
    await user.click(screen.getByRole('button', { name: 'Rotating' }));
    expect(versions()).toEqual(['1EGA', '2GAE', '3AEG', '4EGA']);
  });

  it('shifts the second player', async () => {
    const user = userEvent.setup();
    show(<PhasePlayer pattern="x x r x" how="jump" />);
    const second = () =>
      within(screen.getByRole('row', { name: /^2nd/ }))
        .getAllByRole('cell')
        .map((c) => c.getAttribute('aria-label'));
    expect(second()).toEqual(['clap', 'clap', 'rest', 'clap']);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Shift to hear on its own' }),
      '1 step ahead',
    );
    expect(second()).toEqual(['clap', 'rest', 'clap', 'clap']);
    expect(screen.getByText('The second player is 1 step ahead.')).toBeVisible();
  });
});
