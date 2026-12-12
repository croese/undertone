// Vitest setup: DOM matchers and an in-memory IndexedDB for Dexie.
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// VexFlow needs real font metrics; tests use a fake renderer (see fakeStaffRenderer.ts).
vi.mock('../ui/components/Staff/loadStaffRenderer', async () => {
  const fake = await import('./fakeStaffRenderer');
  return { loadStaffRenderer: () => Promise.resolve(fake) };
});
