'use client';

// «Подтверждать маршрут поездки» (operator 2026-11-30). Asked once (kept on the account; a guest per ride). With a yes,
// during the ride the phone sends its positions every 5 s — they are used only when the driver's GPS is lost.
// Positions that could not be sent (no internet) wait in memory and go with the next send.
import { useEffect, useRef, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { useLiveLocation } from '@/components/useLiveLocation';

const ASK_STATUSES = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'];
const LATER_KEY = 'ily-route-ask-later';

export function RouteConfirm({ status, consent, onAnswered }: { status: string; consent: boolean | null | undefined; onAnswered: () => void }) {
  const { t } = useT();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { setLater(sessionStorage.getItem(LATER_KEY) === '1'); } catch { /* ignore */ } }, []);
  const ask = consent === null && ASK_STATUSES.includes(status) && !later;
  const hide = () => { setLater(true); try { sessionStorage.setItem(LATER_KEY, '1'); } catch { /* ignore */ } };
  useEffect(() => {
    if (!ask) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [ask]);
  async function answer(on: boolean) {
    setBusy(true);
    try { await api('/tracking/route', { method: 'PUT', body: { on } }); } catch { /* asked again next time */ }
    finally { setBusy(false); onAnswered(); }
  }

  const sending = consent === true && status === 'IN_PROGRESS';
  const loc = useLiveLocation(sending, true);
  const queue = useRef<{ lat: number; lng: number; accuracyM: number; sampledAt: string }[]>([]);
  const lastAt = useRef(0);
  useEffect(() => {
    if (!sending || !loc || loc.at === lastAt.current) return;
    lastAt.current = loc.at;
    queue.current.push({ lat: loc.lat, lng: loc.lng, accuracyM: Math.round(loc.accuracyM), sampledAt: new Date(loc.at).toISOString() });
    if (queue.current.length > 2000) queue.current.splice(0, queue.current.length - 2000);
  }, [sending, loc]);
  useEffect(() => {
    if (!sending) return;
    const send = async () => {
      const part = queue.current.slice(0, 500);
      if (!part.length) return;
      try { await api('/tracking/route', { method: 'POST', body: { points: part } }); queue.current.splice(0, part.length); }
      catch (e) { if (e instanceof ApiRequestError && e.status === 409) queue.current = []; /* ride over or consent off */ }
    };
    const id = setInterval(() => { void send(); }, 5000);
    return () => { clearInterval(id); void send(); };
  }, [sending]);

  if (!ask) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center" onClick={hide} data-testid="route-ask">
      <div className="card flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-b-none sm:rounded-b-[20px]" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="route-ask-title">
        <div className="overflow-y-auto p-5">
          <h2 id="route-ask-title" className="text-lg font-bold">📍 {t('track.routeGps.askTitle')}</h2>
          <p className="mt-2 text-sm text-muted">{t('track.routeGps.askBody')}</p>
        </div>
        <div className="flex gap-2 border-t border-edge p-4">
          <button type="button" className="btn-ghost flex-1" disabled={busy} onClick={() => void answer(false)} data-testid="route-ask-no">{t('track.routeGps.no')}</button>
          <button type="button" className="btn-primary flex-1" disabled={busy} onClick={() => void answer(true)} data-testid="route-ask-yes">{t('track.routeGps.yes')}</button>
        </div>
      </div>
    </div>
  );
}
