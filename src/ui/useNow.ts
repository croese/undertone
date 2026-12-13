/**
 * The current time, refreshed every `intervalMs` (default: a minute). Components use it for "due now" /
 * "next review in 3 days" text instead of calling Date.now() while rendering, which would make renders
 * impure (React's purity rule).
 */
import { useEffect, useState } from 'react';

export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}
