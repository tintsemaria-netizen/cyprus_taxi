'use client';

// «Подтверждать маршрут поездки» (operator 2026-11-30). No question: the app already has the phone's location
// permission, and the privacy notice tells it. During the ride (from pickup to drop-off) the phone gives one position
// every ~2 minutes — as little as needed; it is used only when the driver's GPS is lost. Off in the account →
// nothing is sent. Positions that could not be sent (no internet) wait and go with the next send.
import { useEffect, useRef } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';

const EVERY_MS = 120_000;

export function RouteConfirm({ status, consent }: { status: string; consent: boolean | null | undefined }) {
  const sending = consent !== false && status === 'IN_PROGRESS';
  const queue = useRef<{ lat: number; lng: number; accuracyM: number; sampledAt: string }[]>([]);
  useEffect(() => {
    if (!sending || typeof navigator === 'undefined' || !navigator.geolocation) return;
    let stopped = false;
    const take = () => new Promise<void>((done) => {
      navigator.geolocation.getCurrentPosition((p) => {
        queue.current.push({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy ?? 0), sampledAt: new Date(p.timestamp || Date.now()).toISOString() });
        if (queue.current.length > 200) queue.current.splice(0, queue.current.length - 200);
        done();
      }, () => done(), { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 });
    });
    const send = async () => {
      const part = queue.current.slice(0, 200);
      if (!part.length) return;
      try { await api('/tracking/route', { method: 'POST', body: { points: part } }); queue.current.splice(0, part.length); }
      catch (e) { if (e instanceof ApiRequestError && e.status === 409) queue.current = []; /* ride over or switched off */ }
    };
    const round = async () => { await take(); if (!stopped) await send(); };
    void round();
    const id = setInterval(() => { void round(); }, EVERY_MS);
    return () => { stopped = true; clearInterval(id); };
  }, [sending]);
  return null;
}
