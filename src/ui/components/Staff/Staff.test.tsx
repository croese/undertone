import { act, render, screen, waitFor } from '@testing-library/react';
import { key } from '../../../engine/key';
import { parsePitch } from '../../../engine/pitch';
import { renderedModels } from '../../../test/fakeStaffRenderer';
import { Staff } from './Staff';
import { describeStaff } from './describeStaff';
import { loadStaffRenderer } from './loadStaffRenderer';

describe('Staff', () => {
  it('describes the notes for screen readers and hands the model to the renderer', async () => {
    const onLayout = vi.fn();
    const columns = [
      {
        notes: [
          { pitch: parsePitch('E♭4') },
          { pitch: parsePitch('G4'), mark: 'selected' as const },
        ],
      },
    ];
    render(
      <Staff
        clef="treble"
        keySignature={key('B♭', 'major')}
        columns={columns}
        width={300}
        onLayout={onLayout}
      />,
    );
    expect(
      screen.getByRole('img', { name: 'Treble staff, B♭ major: E♭4 G4 (selected)' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(onLayout).toHaveBeenCalled();
    });
    const canvas = screen.getByRole('img').querySelector('div') as HTMLElement;
    expect(renderedModels.get(canvas)).toMatchObject({ clef: 'treble', width: 300 });
  });

  it('shows an error with the description if drawing fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fake = await loadStaffRenderer();
    vi.spyOn(fake, 'renderStaff').mockImplementation(() => {
      throw new Error('boom');
    });
    render(<Staff clef="bass" columns={[]} width={200} />);
    expect(await screen.findByText(/couldn't be drawn/)).toBeInTheDocument();
    expect(spy).toHaveBeenCalled();
  });

  it('follows the container width when none is given', async () => {
    let callback: ResizeObserverCallback = () => undefined;
    const observe = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          callback = cb;
        }
        observe = observe;
        disconnect = vi.fn();
      },
    );
    const onLayout = vi.fn();
    render(<Staff clef="alto" columns={[]} onLayout={onLayout} />);
    expect(observe).toHaveBeenCalled();
    const canvas = screen.getByRole('img').querySelector('div') as HTMLElement;
    Object.defineProperty(canvas, 'clientWidth', { value: 500 });
    act(() => {
      callback([], {} as ResizeObserver);
    });
    await waitFor(() => {
      expect(onLayout).toHaveBeenCalled();
    });
    expect(renderedModels.get(canvas)).toMatchObject({ width: 500 });
    vi.unstubAllGlobals();
  });

  it('with fitBars, puts fewer bars on a system when they would not fit (PR 22 review)', async () => {
    const bar = Array.from({ length: 16 }, () => ({
      pitch: parsePitch('C4'),
      duration: '16' as const,
    }));
    const lines = [{ clef: 'treble' as const, name: 'Chords', notes: [...bar, ...bar] }];
    const draw = (width: number, fitBars: boolean) => {
      const onLayout = vi.fn();
      const { unmount } = render(
        <Staff
          clef="treble"
          columns={[]}
          lines={lines}
          barsPerSystem={2}
          fitBars={fitBars}
          width={width}
          onLayout={onLayout}
        />,
      );
      const canvas = screen.getByRole('img').querySelector('div') as HTMLElement;
      return { onLayout, canvas, unmount };
    };
    // Two bars of sixteenths need over 800 px, one about 490: at 520 they go one a system, at the box's width.
    const fitted = draw(520, true);
    await waitFor(() => {
      expect(fitted.onLayout).toHaveBeenCalled();
    });
    expect(renderedModels.get(fitted.canvas)).toMatchObject({ barsPerSystem: 1, width: 520 });
    fitted.unmount();
    // Without it, two bars a system, drawn wider than the box (it scrolls).
    const wide = draw(400, false);
    await waitFor(() => {
      expect(wide.onLayout).toHaveBeenCalled();
    });
    expect(renderedModels.get(wide.canvas)).toMatchObject({ barsPerSystem: 2 });
    expect((renderedModels.get(wide.canvas)?.width ?? 0) > 400).toBe(true);
  });
});

describe('describeStaff', () => {
  it('handles empty staffs and several columns', () => {
    expect(describeStaff({ clef: 'grand', columns: [] })).toBe('Grand staff, empty');
    // Four parts (M7): each note by voice, a checker warning said as a warning, not "expected".
    expect(
      describeStaff({
        clef: 'grand',
        columns: [
          {
            notes: [
              { pitch: parsePitch('C3'), voice: 'bass', mark: 'warning' },
              { pitch: parsePitch('G3'), voice: 'tenor', mark: 'wrong' },
              { pitch: parsePitch('E4'), voice: 'alto' },
              { pitch: parsePitch('C5'), voice: 'soprano' },
            ],
          },
        ],
      }),
    ).toContain('soprano C5, alto E4, tenor G3 (wrong), bass C3 (warning)');
    // Non-chord tones (M7b): the voice's two eighths in order.
    expect(
      describeStaff({
        clef: 'grand',
        columns: [
          {
            notes: [
              { pitch: parsePitch('C3'), voice: 'bass' },
              { pitch: parsePitch('G3'), voice: 'tenor' },
              {
                pitch: parsePitch('E4'),
                voice: 'alto',
                nct: { pitch: parsePitch('F4'), onBeat: true },
              },
              {
                pitch: parsePitch('C5'),
                voice: 'soprano',
                nct: { pitch: parsePitch('D5'), onBeat: false, mark: 'wrong' },
              },
            ],
          },
        ],
      }),
    ).toContain('soprano C5 then D5 (wrong), alto F4 then E4, tenor G3, bass C3');
    expect(
      describeStaff({
        clef: 'tenor',
        columns: [
          { notes: [{ pitch: parsePitch('A3'), mark: 'wrong' }] },
          { notes: [] },
          { notes: [{ pitch: parsePitch('C4') }] },
        ],
      }),
    ).toBe('Tenor staff: A3 (wrong); then C4');
  });
});
