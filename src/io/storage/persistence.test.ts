import { describe, expect, it, vi } from 'vitest';
import { formatBytes, requestPersistence, storageInfo } from './persistence';

function fakeStorage(persisted: boolean, grant: boolean, usage = 2048) {
  let state = persisted;
  return {
    persisted: vi.fn(() => Promise.resolve(state)),
    persist: vi.fn(() => {
      state = grant;
      return Promise.resolve(grant);
    }),
    estimate: vi.fn(() => Promise.resolve({ usage, quota: 1e9 })),
  };
}

describe('persistent storage', () => {
  it('reports the status and how much is used', async () => {
    expect(await storageInfo(fakeStorage(true, true))).toEqual({
      status: 'persisted',
      usage: 2048,
    });
    expect(await storageInfo(fakeStorage(false, true))).toMatchObject({ status: 'not-persisted' });
    expect(await storageInfo(undefined)).toEqual({ status: 'unsupported' });
  });

  it('asks only when not already persisted, and reports what the browser decided', async () => {
    const already = fakeStorage(true, true);
    expect(await requestPersistence(already)).toBe('persisted');
    expect(already.persist).not.toHaveBeenCalled();
    const granted = fakeStorage(false, true);
    expect(await requestPersistence(granted)).toBe('persisted');
    expect(granted.persist).toHaveBeenCalledTimes(1);
    expect(await requestPersistence(fakeStorage(false, false))).toBe('not-persisted');
    expect(await requestPersistence(undefined)).toBe('unsupported');
  });

  it('never rejects', async () => {
    const broken = {
      persisted: () => Promise.reject(new Error('no')),
      persist: () => Promise.reject(new Error('no')),
      estimate: () => Promise.reject(new Error('no')),
    };
    expect(await storageInfo(broken)).toEqual({ status: 'unsupported' });
    expect(await requestPersistence(broken)).toBe('unsupported');
  });

  it('formats sizes', () => {
    expect(formatBytes(500)).toBe('500 bytes');
    expect(formatBytes(120 * 1024)).toBe('120 KB');
    expect(formatBytes(3.4 * 1024 * 1024)).toBe('3.4 MB');
  });
});
