/**
 * Persistent storage (PLAN §9 M4 note, done in M3b): browsers may clear a site's IndexedDB when the disk
 * runs low, unless the site's storage is "persisted". `navigator.storage.persist()` asks for that.
 * Chrome and Edge decide without a prompt (granted for sites you use a lot, bookmark or install);
 * Firefox asks the user. Safari supports it too.
 *
 * It's a request, not a guarantee, and the browser can still clear data when the user clears it. Backup
 * and restore (M4) is the real safety net; this just makes that need rarer.
 */

export type PersistStatus = 'unsupported' | 'persisted' | 'not-persisted';

export interface StorageInfo {
  status: PersistStatus;
  /** Bytes used by this site, if the browser says. */
  usage?: number;
}

type StorageLike = Pick<StorageManager, 'persist' | 'persisted' | 'estimate'>;

function manager(): StorageLike | undefined {
  const storage = (globalThis.navigator as Navigator | undefined)?.storage as
    StorageLike | undefined;
  return storage && typeof storage.persisted === 'function' ? storage : undefined;
}

export async function storageInfo(storage = manager()): Promise<StorageInfo> {
  if (!storage) return { status: 'unsupported' };
  try {
    const [persisted, estimate] = await Promise.all([
      storage.persisted(),
      typeof storage.estimate === 'function' ? storage.estimate() : Promise.resolve(undefined),
    ]);
    return {
      status: persisted ? 'persisted' : 'not-persisted',
      ...(estimate?.usage !== undefined ? { usage: estimate.usage } : {}),
    };
  } catch {
    return { status: 'unsupported' };
  }
}

/** Ask the browser to keep this site's data. Resolves to the status afterwards; never rejects. */
export async function requestPersistence(storage = manager()): Promise<PersistStatus> {
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    if (await storage.persisted()) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'not-persisted';
  } catch {
    return 'unsupported';
  }
}

/** "120 KB", "3.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} bytes`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
