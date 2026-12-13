import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMidiFile } from '../../../test/readMidiFile';
import { MidiExport } from './MidiExport';

const notes = () => [{ midi: 60, start: 0, duration: 1 }];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MidiExport', () => {
  it('downloads a .mid file named after the title on click', async () => {
    let blob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blob = b as Blob;
      return 'blob:test';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });

    render(<MidiExport title="C major chord" notes={notes} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save as MIDI: C major chord' }));

    expect(clicked).toEqual(['c-major-chord.mid']);
    expect(blob?.type).toBe('audio/midi');
    const file = readMidiFile(new Uint8Array(await (blob as Blob).arrayBuffer()));
    expect(file.name).toBe('C major chord');
    expect(file.notes.map((n) => n.midi)).toEqual([60]);
  });

  it('puts a DownloadURL on the drag so the file can be dropped outside the browser', () => {
    render(<MidiExport title="Take 1" notes={notes} />);
    const button = screen.getByRole('button', { name: 'Save as MIDI: Take 1' });
    expect(button).toHaveAttribute('draggable', 'true');
    const setData = vi.fn();
    fireEvent.dragStart(button, { dataTransfer: { setData, effectAllowed: 'none' } });
    expect(setData).toHaveBeenCalledWith(
      'DownloadURL',
      expect.stringMatching(/^audio\/midi:take-1\.mid:data:audio\/midi;base64,TVRoZA/),
    );
  });

  it('can be disabled (nothing to export yet)', () => {
    render(<MidiExport title="Take" notes={notes} disabled />);
    const button = screen.getByRole('button', { name: 'Save as MIDI: Take' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('draggable', 'false');
  });
});
