'use client';

// Driver GPS on a ride (operator 2026-11-30): a heartbeat every 5 s so the office can tell «location off» from
// «no contact with the phone», and a full-screen reminder when location is off during the ride.
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { playOfferChime } from '@/lib/driver-alerts';

export type GpsPulseState = 'ok' | 'off' | 'nofix';

/** Heartbeat while a ride is in progress (with or without a fix). */
export function useTripPulse(onRide: boolean, stateRef: React.MutableRefObject<() => GpsPulseState>): void {
  useEffect(() => {
    if (!onRide) return;
    const beat = () => { void api('/driver/pulse', { method: 'POST', body: { gps: stateRef.current() } }).catch(() => {}); };
    beat();
    const t = setInterval(beat, 5000);
    return () => clearInterval(t);
  }, [onRide, stateRef]);
}

/**
 * «Включите геолокацию» over the whole screen while the ride is in progress and location is off. A tap on the
 * dark backdrop hides it; it comes back after 30 s if location is still off. «Я включил — проверить» asks the
 * phone for location again (a tap, so the browser may show its prompt).
 */
export function GpsOffSheet({ show, onRetry }: { show: boolean; onRetry: () => void }) {
  const { t } = useT();
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const rang = useRef(false);
  useEffect(() => { if (!show) { setHiddenAt(null); rang.current = false; } }, [show]);
  useEffect(() => { if (hiddenAt == null) return; const x = setTimeout(() => { setHiddenAt(null); tick((n) => n + 1); }, 30_000); return () => clearTimeout(x); }, [hiddenAt]);
  const open = show && hiddenAt == null;
  useEffect(() => { if (open && !rang.current) { rang.current = true; playOfferChime(); } if (!open) rang.current = false; }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setHiddenAt(Date.now()); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" onClick={() => setHiddenAt(Date.now())} data-testid="gps-off-sheet">
      <div className="card flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col overflow-hidden !border-danger/60" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-labelledby="gps-off-title">
        <div className="overflow-y-auto p-5">
          <div className="text-4xl" aria-hidden="true">📡</div>
          <h2 id="gps-off-title" className="mt-2 text-xl font-bold text-danger">{t('driver.gpsGuard.offTitle')}</h2>
          <p className="mt-2 text-sm">{t('driver.gpsGuard.offBody')}</p>
          <p className="mt-2 text-xs text-muted">{t('driver.gpsGuard.offFix')}</p>
        </div>
        <div className="border-t border-edge p-4">
          <button type="button" className="btn-primary w-full" onClick={onRetry} data-testid="gps-off-retry">{t('driver.gpsGuard.retry')}</button>
        </div>
      </div>
    </div>
  );
}
