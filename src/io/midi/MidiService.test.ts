import { FakeMidiAccess, FakeMidiInput, fakeNavigator } from '../../test/fakeMidi';
import { manualTimers } from '../../test/manualTimers';
import { MidiService } from './MidiService';
import type { NoteEvent } from './types';

async function setup(opts: { access?: FakeMidiAccess | 'deny'; mode?: 'release' | 'hold' } = {}) {
  const access = opts.access ?? new FakeMidiAccess();
  const timers = manualTimers();
  const service = new MidiService(timers, fakeNavigator(access), {
    mode: opts.mode ?? 'release',
    holdMs: 300,
  });
  const events: NoteEvent[] = [];
  service.subscribe((e) => events.push(e));
  await service.init();
  return {
    access: access as FakeMidiAccess,
    timers,
    service,
    events,
    types: () => events.map((e) => e.type),
  };
}

describe('MidiService: Web MIDI', () => {
  it('reports unsupported when the browser has no Web MIDI', async () => {
    const service = new MidiService(manualTimers(), undefined);
    await service.init();
    expect(service.getState().status).toBe('unsupported');
  });

  it('reports denied when permission is refused', async () => {
    const { service } = await setup({ access: 'deny' });
    expect(service.getState().status).toBe('denied');
  });

  it('lists devices and follows hot-plug', async () => {
    const { access, service } = await setup();
    const states: number[] = [];
    service.onStateChange((s) => states.push(s.devices.length));
    expect(service.getState()).toMatchObject({ status: 'ready', devices: [] });
    access.plug(new FakeMidiInput('ks', 'KeyStep 37', 'Arturia'));
    expect(service.getState().devices).toEqual([
      { id: 'ks', name: 'KeyStep 37', manufacturer: 'Arturia', state: 'connected' },
    ]);
    expect(states.at(-1)).toBe(1);
  });

  it('turns MIDI messages into note events, with velocity-0 note-on as note-off', async () => {
    const { access, service, events } = await setup();
    const ks = new FakeMidiInput('ks', 'KeyStep');
    access.plug(ks);
    ks.send([0x90, 60, 100], 12);
    expect(service.snapshot().held).toEqual([60]);
    ks.send([0x90, 60, 0], 20);
    expect(events.slice(0, 2)).toEqual([
      { type: 'noteOn', midi: 60, velocity: 100, time: 12, source: 'midi' },
      { type: 'noteOff', midi: 60, time: 20, source: 'midi' },
    ]);
    expect(service.snapshot().held).toEqual([]);
  });

  it('tracks the sustain pedal', async () => {
    const { access, service, types } = await setup();
    const ks = new FakeMidiInput('ks', 'KeyStep');
    access.plug(ks);
    ks.sustain(true);
    ks.noteOn(60);
    ks.noteOff(60);
    expect(service.snapshot()).toMatchObject({ held: [], sounding: [60], sustain: true });
    ks.sustain(false);
    expect(service.snapshot()).toMatchObject({ sounding: [], sustain: false });
    expect(types()).toContain('sustain');
  });

  it('all-notes-off releases MIDI notes', async () => {
    const { access, service } = await setup();
    const ks = new FakeMidiInput('ks', 'KeyStep');
    access.plug(ks);
    ks.noteOn(60);
    ks.noteOn(64);
    ks.send([0xb0, 123, 0]);
    expect(service.snapshot().held).toEqual([]);
  });

  it('listens only to the selected device, falling back to all when it is missing', async () => {
    const { access, service } = await setup();
    const a = new FakeMidiInput('a', 'A');
    const b = new FakeMidiInput('b', 'B');
    access.plug(a);
    access.plug(b);
    service.selectInput('b');
    expect(service.getState().listeningToAll).toBe(false);
    a.noteOn(60);
    expect(service.snapshot().held).toEqual([]);
    b.noteOn(62);
    expect(service.snapshot().held).toEqual([62]);

    service.selectInput('missing');
    expect(service.getState().listeningToAll).toBe(true);
    a.noteOn(64);
    expect(service.snapshot().held).toContain(64);
  });

  it('releases stuck notes when a device is unplugged', async () => {
    const { access, service } = await setup();
    const ks = new FakeMidiInput('ks', 'KeyStep');
    access.plug(ks);
    ks.noteOn(60);
    access.unplug('ks');
    expect(service.snapshot().held).toEqual([]);
    expect(ks.onmidimessage).toBeNull();
  });

  it('can retry after being denied', async () => {
    const { service } = await setup({ access: 'deny' });
    await service.init();
    expect(service.getState().status).toBe('denied');
  });
});

describe('MidiService: shared input from all sources', () => {
  it('on-screen and computer keys produce the same events as MIDI', async () => {
    const { service, events } = await setup();
    service.press(60, 'onscreen');
    service.press(64, 'qwerty');
    service.release(60, 'onscreen');
    service.release(64, 'qwerty');
    expect(events.map((e) => [e.type, e.source])).toEqual([
      ['noteOn', 'onscreen'],
      ['noteOn', 'qwerty'],
      ['noteOff', 'onscreen'],
      ['noteOff', 'qwerty'],
      ['chord', 'qwerty'],
    ]);
    expect(events.at(-1)).toMatchObject({ type: 'chord', midis: [60, 64] });
  });

  it('a note held by two sources is released only when both let go', async () => {
    const { service, types } = await setup();
    service.press(60, 'midi');
    service.press(60, 'onscreen');
    service.release(60, 'midi');
    expect(service.snapshot().held).toEqual([60]);
    service.release(60, 'onscreen');
    expect(service.snapshot().held).toEqual([]);
    expect(types().filter((t) => t === 'noteOn')).toHaveLength(1);
  });

  it('ignores releases from a source that did not press', async () => {
    const { service } = await setup();
    service.press(60, 'midi');
    service.release(60, 'qwerty');
    expect(service.snapshot().held).toEqual([60]);
  });

  it('releaseSource lets go of one source only', async () => {
    const { service } = await setup();
    service.press(60, 'qwerty');
    service.press(62, 'onscreen');
    service.releaseSource('qwerty');
    expect(service.snapshot().held).toEqual([62]);
  });

  it('emits a sequence after a pause', async () => {
    const { service, events, timers } = await setup();
    service.setSequenceGap(500);
    service.press(60, 'qwerty');
    service.release(60, 'qwerty');
    service.press(62, 'qwerty');
    service.release(62, 'qwerty');
    timers.advance(500);
    expect(events.at(-1)).toMatchObject({
      type: 'sequence',
      notes: [{ midi: 60 }, { midi: 62 }],
    });
  });

  it('flushSequence ends a melody immediately', async () => {
    const { service, events } = await setup();
    service.press(60, 'onscreen');
    service.flushSequence();
    expect(events.at(-1)).toMatchObject({ type: 'sequence' });
  });

  it('hold capture mode via configureCapture', async () => {
    const { service, events, timers } = await setup();
    service.configureCapture({ mode: 'hold', holdMs: 200 });
    service.press(60, 'onscreen');
    service.press(64, 'onscreen');
    timers.advance(200);
    expect(events.at(-1)).toMatchObject({ type: 'chord', midis: [60, 64] });
  });
});

describe('MidiService: latch mode', () => {
  it('toggles keys on and off and submits them as one chord', async () => {
    const { service, events } = await setup();
    service.setLatch(true);
    expect(service.isLatched).toBe(true);
    service.toggleLatched(60, 'onscreen');
    service.toggleLatched(64, 'onscreen');
    service.toggleLatched(67, 'onscreen');
    service.toggleLatched(64, 'onscreen'); // off again
    expect(service.snapshot().latched).toEqual([60, 67]);
    expect(events.some((e) => e.type === 'chord')).toBe(false);
    service.submitLatch();
    expect(events.filter((e) => e.type === 'chord')).toEqual([
      expect.objectContaining({ midis: [60, 67], source: 'onscreen' }),
    ]);
    expect(service.snapshot()).toMatchObject({ held: [], latched: [] });
  });

  it('submit with nothing latched does nothing', async () => {
    const { service, events } = await setup();
    service.setLatch(true);
    service.submitLatch();
    expect(events).toEqual([]);
  });

  it('turning latch off releases latched keys', async () => {
    const { service } = await setup();
    service.setLatch(true);
    service.toggleLatched(60, 'qwerty');
    service.setLatch(false);
    expect(service.snapshot()).toMatchObject({ held: [], latched: [] });
    service.setLatch(false); // no-op
  });

  it('MIDI keys still use chord capture while latch is on', async () => {
    const { service, events } = await setup();
    service.setLatch(true);
    service.press(60, 'midi');
    service.release(60, 'midi');
    expect(events.at(-1)).toMatchObject({ type: 'chord', midis: [60], source: 'midi' });
  });
});

describe('MidiService: lifecycle', () => {
  it('dispose detaches devices and listeners', async () => {
    const { access, service, events } = await setup();
    const ks = new FakeMidiInput('ks', 'KeyStep');
    access.plug(ks);
    service.dispose();
    expect(ks.onmidimessage).toBeNull();
    service.press(60, 'onscreen');
    expect(events).toEqual([]);
  });
});
