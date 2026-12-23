// Key signatures in lessons: one in every clef, and a tune written with its own.
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { key } from '../../../engine/key';
import { renderedModels } from '../../../test/fakeStaffRenderer';
import { testServices } from '../../../test/renderApp';
import { MarkedExample } from './MarkedExample';
import { ScaleBuilder } from './ScaleBuilder';
import { SignatureClefs } from './SignatureClefs';

const withServices = (ui: ReactNode) =>
  render(<ServicesProvider services={testServices('none')}>{ui}</ServicesProvider>);

/** What the staff with this label was asked to draw. */
async function drawn(label: RegExp) {
  const canvas = screen.getByRole('img', { name: label }).querySelector('div') as HTMLElement;
  await waitFor(() => {
    expect(renderedModels.has(canvas)).toBe(true);
  });
  return renderedModels.get(canvas);
}

describe('the scale builder', () => {
  it('marks the steps between numbers, but not between names, which fill the row', async () => {
    const { unmount } = withServices(<ScaleBuilder />);
    expect(await screen.findByText(/Steps: W, W, H/)).toBeInTheDocument();
    unmount();
    withServices(<ScaleBuilder names />);
    const labels = await screen.findByText(/^Labels: tonic, supertonic/);
    expect(labels).not.toHaveTextContent('Steps:');
    expect(screen.getByRole('status')).toHaveTextContent('C major: W W H W W W H');
  });
});

describe('key signatures in lessons', () => {
  it('shows one signature in all four clefs', async () => {
    withServices(<SignatureClefs keySig="C♯-major" caption="All seven sharps" />);
    expect(screen.getByRole('group', { name: 'All seven sharps' })).toBeInTheDocument();
    for (const clef of ['treble', 'bass', 'alto', 'tenor'])
      expect(await drawn(new RegExp(`^The key signature of C♯ major, ${clef} clef`))).toMatchObject(
        { clef, keySignature: key('C♯', 'major'), columns: [] },
      );
  });

  it('writes a tune with its key signature, or without', async () => {
    const tune = { notes: 'A4 C#5 F#5 A4', rhythm: 'q q q q', time: '4/4' };
    withServices(
      <>
        <MarkedExample {...tune} caption="With." keySig="A-major" />
        <MarkedExample {...tune} caption="Without." />
      </>,
    );
    const withKey = await drawn(/^With\./);
    expect(withKey?.keySignature).toEqual(key('A', 'major'));
    expect(withKey?.rhythm?.carryAccidentals).toBe(true);
    expect((await drawn(/^Without\./))?.keySignature).toBeUndefined();
  });
});
