// The set calculator, its clock, the table of set classes (M9c), and the Sandbox tab that takes held notes.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { connectServices } from '../../../app/wiring';
import { renderApp, testServices } from '../../../test/renderApp';
import { PitchClassSets, SetClassTable } from '../Lesson/PitchClassSets';
import { SetCalculator } from './SetCalculator';

const show = (ui: ReactNode) =>
  render(<ServicesProvider services={testServices('none')}>{ui}</ServicesProvider>);
const facts = () => screen.getByTestId('set-facts');

it('names a set chosen on the clock or typed, with the working', async () => {
  const user = userEvent.setup();
  show(<SetCalculator />);
  expect(screen.getByText(/Choose some notes/)).toBeInTheDocument();
  for (const hour of [/^11, B/, /^2, D/, /^3, D♯/, /^7, G/])
    await user.click(screen.getByRole('button', { name: hour }));
  expect(facts()).toHaveTextContent('[11, 2, 3, 7]');
  expect(facts()).toHaveTextContent('(0148)');
  expect(facts()).toHaveTextContent('4–19');
  expect(facts()).toHaveTextContent('101310');
  expect(screen.getByText(/The spans tie/)).toBeInTheDocument();

  const input = screen.getByRole('textbox', { name: 'Numbers or notes' });
  await user.clear(input);
  await user.type(input, 'C Db E F#');
  expect(input).toHaveValue('C Db E F#');
  expect(facts()).toHaveTextContent('4–Z29 (0137)');
  await user.type(input, ' 12');
  expect(screen.getByText(/Type numbers from 0 to 11/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(input).toHaveValue('');
});

it('transposes and inverts, and marks the new set on the clock', async () => {
  const user = userEvent.setup();
  show(<PitchClassSets set="2 4 5" show="normal|operation" op="T7I" />);
  expect(screen.getByText('T₇I of [2, 4, 5] = [2, 3, 5]')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^3, .*second set/ })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Transpose' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'n' }), '10');
  expect(screen.getByText('T₁₀ of [2, 4, 5] = [0, 2, 3]')).toBeInTheDocument();
  expect(screen.queryByText('Prime form')).not.toBeInTheDocument();
});

it('copes with sets too small or too large for the table', async () => {
  const user = userEvent.setup();
  show(<SetCalculator start={[5]} />);
  expect(facts()).toHaveTextContent('For sets of 3 to 9 notes only');
  const input = screen.getByRole('textbox');
  await user.clear(input);
  await user.type(input, '0 1 2 3 4 5 6 7 8 9 10 11');
  expect(facts()).toHaveTextContent('12, 12, 12, 12, 12, 6');
  expect(facts()).not.toHaveTextContent('Complement');
});

it('lists every set class beside its complement', async () => {
  const user = userEvent.setup();
  show(<SetClassTable />);
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').length - 1;
  expect(rows()).toBe(12);
  for (const [name, count] of [
    ['4 and 8 notes', 29],
    ['5 and 7 notes', 38],
    ['6 notes', 50],
  ] as const) {
    await user.click(screen.getByRole('button', { name }));
    expect(rows()).toBe(count);
  }
  await user.click(screen.getByRole('checkbox', { name: 'Z-related only' }));
  expect(rows()).toBe(30);
  expect(screen.getByRole('table')).toHaveTextContent('6–Z29 (023679)*');
});

it('Sandbox: held notes make a set that stays when they’re let go', async () => {
  const services = testServices('none');
  const disconnect = connectServices(services, window);
  await act(async () => {
    await Promise.resolve();
  });
  renderApp('/sandbox?tab=sets', services);
  const press = (m: number) => {
    act(() => {
      services.midi.press(m, 'midi');
    });
  };
  const release = (m: number) => {
    act(() => {
      services.midi.release(m, 'midi');
    });
  };
  expect(screen.queryByLabelText('Key')).not.toBeInTheDocument();
  for (const m of [60, 64, 67]) press(m);
  expect(facts()).toHaveTextContent('[0, 4, 7]');
  for (const m of [60, 67, 64]) release(m);
  expect(facts()).toHaveTextContent('[0, 4, 7]');
  press(61);
  expect(facts()).toHaveTextContent('[1]');
  press(62);
  release(61);
  press(63);
  expect(facts()).toHaveTextContent('[1, 2, 3]');
  disconnect();
});

it('typing in the box doesn’t play or lose focus', () => {
  show(<SetCalculator live />);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'E♭' } });
  expect(facts()).toHaveTextContent('[3]');
});
