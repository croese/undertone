/**
 * Sandbox recorder (PLAN §9 M3 "MIDI export"): Record, play anything (MIDI keyboard, on-screen piano,
 * computer keys), Stop, then save the take as a .mid file or drag it into a DAW. The timing is kept as
 * played; the take starts at the first note. Recording logic is `io/midi/takeRecorder.ts`.
 */
import { useEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import type { MidiFileNote } from '../../../io/midi/midiFile';
import { TakeRecorder } from '../../../io/midi/takeRecorder';
import { Button } from '../Button';
import { MidiExport } from '../MidiExport/MidiExport';
import styles from './Recorder.module.css';

function describe(count: number, seconds: number): string {
  return `${String(count)} note${count === 1 ? '' : 's'}, ${seconds.toFixed(1)} s`;
}

export function Recorder() {
  const { midi } = useServices();
  const [recording, setRecording] = useState(false);
  const [take, setTake] = useState<MidiFileNote[]>([]);
  const [status, setStatus] = useState('');
  const recorder = useRef<TakeRecorder | null>(null);
  const [takeNumber, setTakeNumber] = useState(0);

  useEffect(() => {
    if (!recording) return;
    const r = new TakeRecorder();
    recorder.current = r;
    return midi.subscribe((event) => {
      if (event.type !== 'noteOn' && event.type !== 'noteOff' && event.type !== 'sustain') return;
      r.add(event);
      setStatus(
        r.isEmpty ? 'Recording: play something' : `Recording: ${String(r.noteCount)} notes`,
      );
    });
  }, [recording, midi]);

  const start = () => {
    setTake([]);
    setStatus('Recording: play something');
    setRecording(true);
  };

  const stop = () => {
    const r = recorder.current;
    const notes = r?.notes(performance.now()) ?? [];
    setRecording(false);
    setTake(notes);
    if (notes.length > 0) setTakeNumber((n) => n + 1);
    const seconds = notes.reduce((end, n) => Math.max(end, n.start + n.duration), 0);
    setStatus(
      notes.length === 0 ? 'Nothing recorded.' : `Take: ${describe(notes.length, seconds)}`,
    );
  };

  return (
    <div className={styles.recorder}>
      {recording ? (
        <Button variant="primary" onClick={stop}>
          <span aria-hidden="true">■</span> Stop
        </Button>
      ) : (
        <Button onClick={start}>
          <span aria-hidden="true" className={styles.dot}>
            ●
          </span>{' '}
          Record
        </Button>
      )}
      <MidiExport
        title={`Sandbox take ${String(takeNumber)}`}
        notes={() => take}
        disabled={recording || take.length === 0}
      />
      <span className={styles.status} role="status">
        {status}
      </span>
    </div>
  );
}
