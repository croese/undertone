/**
 * "MIDI" button: click to save the notes as a .mid file, or drag it out of the browser into a DAW or
 * a folder (PLAN §9 M3 "MIDI export").
 *
 * Dragging uses Chrome's `DownloadURL` drag data ("mime:filename:url"): dropping it outside the browser
 * makes Chrome write the file there. The URL is a data: URL built when the drag starts, so it needs no
 * clean-up. Other browsers ignore `DownloadURL`; clicking still downloads.
 *
 * `notes` is a function so the file is built only when it's wanted (and from the latest state, for the
 * Sandbox recorder).
 */
import type { DragEvent } from 'react';
import { midiFileName, writeMidiFile, type MidiFileNote } from '../../../io/midi/midiFile';
import { Button } from '../Button';
import { downloadFile } from './downloadFile';
import styles from './MidiExport.module.css';

const MIME = 'audio/midi';

export interface MidiExportProps {
  /** Names the file and its track, e.g. "Perfect authentic cadence in D major". */
  title: string;
  notes: () => MidiFileNote[];
  label?: string;
  bpm?: number;
  disabled?: boolean;
}

function fileBytes({ title, notes, bpm }: MidiExportProps): Uint8Array {
  return writeMidiFile(notes(), { name: title, ...(bpm ? { bpm } : {}) });
}

function dataUrl(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:${MIME};base64,${btoa(binary)}`;
}

export function MidiExport(props: MidiExportProps) {
  const { title, label = 'MIDI', disabled } = props;
  const name = midiFileName(title);

  const onDragStart = (e: DragEvent<HTMLButtonElement>) => {
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('DownloadURL', `${MIME}:${name}:${dataUrl(fileBytes(props))}`);
  };

  return (
    <Button
      className={styles.export}
      draggable={!disabled}
      disabled={disabled}
      onDragStart={onDragStart}
      onClick={() => {
        downloadFile(fileBytes(props), name, MIME);
      }}
      aria-label={`Save as MIDI: ${title}`}
      title="Click to save a .mid file, or drag into your DAW"
    >
      <span aria-hidden="true">⬇</span> {label}
    </Button>
  );
}
