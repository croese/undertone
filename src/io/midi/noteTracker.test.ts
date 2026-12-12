import { NoteTracker } from './noteTracker';

describe('NoteTracker', () => {
  it('tracks held keys', () => {
    const t = new NoteTracker();
    t.press(64);
    t.press(60);
    expect(t.held()).toEqual([60, 64]);
    expect(t.release(60).stopped).toEqual([60]);
    expect(t.held()).toEqual([64]);
    expect(t.isHeld(64)).toBe(true);
  });

  it('ignores releases of keys that were never pressed', () => {
    const t = new NoteTracker();
    expect(t.release(60).stopped).toEqual([]);
  });

  it('keeps released notes sounding while the pedal is down', () => {
    const t = new NoteTracker();
    t.setSustain(true);
    t.press(60);
    expect(t.release(60).stopped).toEqual([]);
    expect(t.held()).toEqual([]);
    expect(t.sounding()).toEqual([60]);
    expect(t.sustain).toBe(true);
    expect(t.setSustain(false).stopped).toEqual([60]);
    expect(t.sounding()).toEqual([]);
  });

  it('re-pressing a sustained note makes it held again', () => {
    const t = new NoteTracker();
    t.setSustain(true);
    t.press(60);
    t.release(60);
    t.press(60);
    expect(t.setSustain(false).stopped).toEqual([]);
    expect(t.held()).toEqual([60]);
  });

  it('reset stops everything', () => {
    const t = new NoteTracker();
    t.press(60);
    t.setSustain(true);
    t.press(62);
    t.release(62);
    expect(t.reset().stopped).toEqual([60, 62]);
    expect(t.sounding()).toEqual([]);
    expect(t.sustain).toBe(false);
  });
});
