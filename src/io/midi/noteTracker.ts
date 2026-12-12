/**
 * Tracks which keys are held and which notes are sounding, including the sustain pedal.
 *
 * Two sets, because they answer different questions:
 * - `held`: keys physically down. Chord capture uses this, so the pedal doesn't merge chords.
 * - `sounding`: what you'd hear, i.e. held keys plus keys released while the pedal is down. The
 *   on-screen keyboard and the audio echo follow this.
 */

export interface TrackerChange {
  /** Notes that stopped sounding because of this call (release, or the pedal going up). */
  stopped: number[];
}

export class NoteTracker {
  private readonly heldSet = new Set<number>();
  private readonly sustainedSet = new Set<number>();
  private pedal = false;

  press(midi: number): TrackerChange {
    this.heldSet.add(midi);
    this.sustainedSet.delete(midi);
    return { stopped: [] };
  }

  release(midi: number): TrackerChange {
    if (!this.heldSet.delete(midi)) return { stopped: [] };
    if (this.pedal) {
      this.sustainedSet.add(midi);
      return { stopped: [] };
    }
    return { stopped: [midi] };
  }

  setSustain(down: boolean): TrackerChange {
    this.pedal = down;
    if (down) return { stopped: [] };
    const stopped = [...this.sustainedSet];
    this.sustainedSet.clear();
    return { stopped };
  }

  /** Release everything (device unplugged, "all notes off", window lost focus). */
  reset(): TrackerChange {
    const stopped = this.sounding();
    this.heldSet.clear();
    this.sustainedSet.clear();
    this.pedal = false;
    return { stopped };
  }

  isHeld(midi: number): boolean {
    return this.heldSet.has(midi);
  }

  held(): number[] {
    return [...this.heldSet].sort((a, b) => a - b);
  }

  sounding(): number[] {
    return [...new Set([...this.heldSet, ...this.sustainedSet])].sort((a, b) => a - b);
  }

  get sustain(): boolean {
    return this.pedal;
  }
}
