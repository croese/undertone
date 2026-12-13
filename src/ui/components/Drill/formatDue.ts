/** "now", "in 3 hours", "tomorrow", "in 5 days" (plus the date for anything over a day). */
export function formatDue(due: number, now: number): string {
  const ms = due - now;
  if (ms <= 60_000) return 'now';
  const hours = ms / 3_600_000;
  if (hours < 1) return `in ${Math.round(ms / 60_000)} minutes`;
  if (hours < 20) return `in ${Math.round(hours)} hour${Math.round(hours) === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  const date = new Date(due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return days <= 1 ? `tomorrow (${date})` : `in ${days} days (${date})`;
}

/** 2500 → "2.5 s", 3000 → "3 s". */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString('en', { maximumFractionDigits: 1 })} s`;
}
