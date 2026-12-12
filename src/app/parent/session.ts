import { useEffect, useState } from 'react';
import type { Settings } from './settings';

const KEY = 'allo.session.v1';
const MINUTE = 60_000;

export function loadSessionStart(): number | null {
  try {
    const value = Number(sessionStorage.getItem(KEY));
    return value > 0 && value <= Date.now() ? value : null;
  } catch {
    return null;
  }
}

export function saveSessionStart(startedAt: number): void {
  try {
    sessionStorage.setItem(KEY, String(startedAt));
  } catch {
    // Лимит действует в текущей вкладке даже без хранилища.
  }
}

export function chargeAt(startedAt: number, minutes: number, now: number): number {
  return Math.max(0, Math.min(1, (startedAt + minutes * MINUTE - now) / (minutes * MINUTE)));
}

export function useSessionCharge(startedAt: number | null, minutes: Settings['minutes']): number | undefined {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (startedAt === null || minutes === null) return;
    const deadline = startedAt + minutes * MINUTE;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      if (current < deadline) timer = setTimeout(tick, Math.min(1000, deadline - current));
    };
    const initial = setTimeout(tick, 0);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(initial);
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [startedAt, minutes]);

  return startedAt === null || minutes === null ? undefined : chargeAt(startedAt, minutes, now);
}
