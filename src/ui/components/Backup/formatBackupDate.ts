/** A backup's date for display, e.g. "13 Dec 2026" (the browser's locale). */
export function formatBackupDate(at: number): string {
  return new Date(at).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
