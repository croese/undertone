import { db } from './db';
import { DEFAULT_SETTINGS, useSettingsStore } from './settingsStore';

describe('settingsStore', () => {
  beforeEach(async () => {
    useSettingsStore.getState().reset();
    await db.settings.clear();
  });

  it('starts with defaults', () => {
    expect(useSettingsStore.getState()).toMatchObject(DEFAULT_SETTINGS);
  });

  it('persists changes to IndexedDB (data only, no functions)', async () => {
    useSettingsStore.getState().set({ captureMode: 'hold', midiInputId: 'ks' });
    await vi.waitFor(async () => {
      const row = await db.settings.get('settings');
      expect(row?.state).toMatchObject({ captureMode: 'hold', midiInputId: 'ks' });
    });
    const row = await db.settings.get('settings');
    expect(row?.state).not.toHaveProperty('set');
    expect(row?.version).toBe(1);
  });

  it('rehydrates saved settings, filling missing fields with defaults', async () => {
    await db.settings.put({ id: 'settings', state: { theme: 'dark' }, version: 1 });
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  it('removeItem clears the row', async () => {
    useSettingsStore.getState().set({ theme: 'light' });
    await vi.waitFor(async () => {
      expect(await db.settings.get('settings')).toBeDefined();
    });
    useSettingsStore.persist.clearStorage();
    await vi.waitFor(async () => {
      expect(await db.settings.get('settings')).toBeUndefined();
    });
  });
});
