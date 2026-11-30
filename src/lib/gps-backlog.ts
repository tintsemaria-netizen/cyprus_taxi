'use client';

// Driver GPS kept on the phone while there is no internet (2026-11-30): airplane mode, mountains, a dead zone.
// The samples go to /driver/location/backlog when the connection is back, so the ride's route has no hole.
import { api } from '@/lib/api-client';

export interface BacklogSample { lat: number; lng: number; accuracyM: number; heading?: number; speed?: number; sampledAt: string; gpsSession: string; sequence: number }
const KEY = 'ily-gps-backlog';
const MAX = 3000; // ~4 h at one sample per 5 s
let mem: BacklogSample[] | null = null;
let flushing = false;

function load(): BacklogSample[] {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY) || '[]') as BacklogSample[]; } catch { mem = []; }
  return mem;
}
function store(): void { try { localStorage.setItem(KEY, JSON.stringify(mem ?? [])); } catch { /* storage full / private mode */ } }

export function queueGpsSample(s: BacklogSample): void {
  const q = load();
  q.push(s);
  if (q.length > MAX) q.splice(0, q.length - MAX);
  store();
}

/** Sends what was kept, 500 at a time; stops at the first failure (still offline). */
export async function flushGpsBacklog(): Promise<void> {
  if (flushing) return;
  const q = load();
  if (!q.length) return;
  flushing = true;
  try {
    while (q.length) {
      const part = q.slice(0, 500);
      await api('/driver/location/backlog', { method: 'POST', body: { samples: part } });
      q.splice(0, part.length);
      store();
    }
  } catch { /* try again with the next sample */ } finally { flushing = false; }
}
