'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT, MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';
import AutoMapView, { type MapMarker } from '@/components/AutoMapView';

// A driver's trips — ONE tool (2026-11-28, operator): the driver's own «Поездки» (menu preview and full page), and
// read-only in the admin's and the fleet owner's per-driver report. One list by day; a tapped trip opens its card
// with the order number and the whole route on a map (TripRouteMap, also used on the dispatch booking page).

export interface TripCard {
  bookingId: string; reference: string; at: string; pickupLabel: string; dropoffLabel: string; vClass: string; passengerCount: number;
  driverStatus: string; fare: { label: string; cents: number | null; currency: string }; payment: string | null;
  car?: { plate: string; label: string };
}


export function useDriverFmt() {
  const { t, fmt } = useT();
  const money = (cents: number | null, currency = 'EUR') => {
    if (cents == null) return '—';
    try { return fmt.money(cents, currency); } catch { return `${(cents / 100).toFixed(2)} ${currency}`; }
  };
  const dur = (s: number) => (s < 60 ? t('driver.units.sec', { n: s }) : s < 3600 ? t('driver.units.min', { n: Math.round(s / 60) }) : t('driver.units.hourMin', { h: Math.floor(s / 3600), m: Math.round((s % 3600) / 60) }));
  const km = (m: number) => (m < 1000 ? t('driver.units.meters', { n: Math.round(m) }) : t('driver.units.km', { n: (m / 1000).toFixed(1) }));
  // Translate a dynamic key, falling back to the given text when the catalog has no entry.
  const tOr = (key: string, fallback: string) => { const v = t(key as MsgKey); return v === key ? fallback : v; };
  const statusLabel = (st: string) => (st === 'RELEASED' ? t('driver.status.RELEASED') : tOr(`common.status.${st}`, st.replace(/_/g, ' ')));
  const fareLabel = (l: string) => tOr(`driver.fareLabel.${l}`, l);
  const paymentLabel = (pm: string) => tOr(`driver.payment.${pm}`, pm);
  return { money, dur, km, tOr, statusLabel, fareLabel, paymentLabel };
}


// Only the time: the day is the header above (one list by day, 2026-11-28).
function TripRow({ t, onClick }: { t: TripCard; onClick?: () => void }) {
  const { fmt } = useT();
  const { money, statusLabel, fareLabel, paymentLabel } = useDriverFmt();
  const badge = t.driverStatus === 'COMPLETED' ? 'text-accent' : t.driverStatus === 'RELEASED' ? 'text-muted' : 'text-warn';
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-edge p-2 text-start text-sm">
      <div className="min-w-0">
        <div className="truncate">{t.pickupLabel} → {t.dropoffLabel}</div>
        <div className="text-xs text-muted">{fmt.time(t.at)}{t.car ? <> · <span className="font-mono" data-testid="trip-plate">{t.car.plate}</span></> : null} · <span className={badge}>{statusLabel(t.driverStatus)}</span></div>
      </div>
      <div className="shrink-0 text-end"><div className="font-medium">{t.fare.cents != null ? money(t.fare.cents, t.fare.currency) : (t.fare.label === 'Pending' ? fareLabel('Pending') : '—')}</div><div className="text-xs text-muted">{fareLabel(t.fare.label)}{t.payment ? ` · ${paymentLabel(t.payment)}` : ''}</div></div>
    </button>
  );
}


export function TripsSection({ onOpen, activeDetail, onCloseDetail, onSettled, preview = false, apiBase, title = true }: { onOpen: (id: string) => void; activeDetail: string | null; onCloseDetail: () => void; onSettled: () => void; preview?: boolean;
  /** Staff (admin / fleet owner, 2026-11-28): `${base}/${driverId}/report` — the same list and details, read-only. */
  apiBase?: string; title?: boolean }) {
  // One list, newest first, no Сегодня / Неделя / Месяц (2026-11-28, operator): a day header — «Сегодня», «Вчера»,
  // then the date — above each day's trips; scrolling down loads older ones. The menu preview shows the last few.
  const { t, tError, locale } = useT();
  const [items, setItems] = useState<TripCard[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const busyRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadPage = useCallback(async (reset: boolean, from: string | null) => {
    if (busyRef.current) return;
    busyRef.current = true; setLoading(true); setErr(null);
    try {
      const q = new URLSearchParams({ limit: preview ? '3' : '20', ...(reset || !from ? {} : { cursor: from }) });
      const r = await api<{ items: TripCard[]; nextCursor: string | null }>(apiBase ? `${apiBase}/trips?${q}` : `/driver/trips?${q}`);
      setItems((prev) => (reset ? r.items : [...prev, ...r.items])); setCursor(preview ? null : r.nextCursor);
    } catch (e) { setErr(e ? tError(e) : t('driver.trips.loadFailed')); } finally { busyRef.current = false; setLoading(false); }
  }, [preview, apiBase, t, tError]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadPage(true, null); }, []);
  useRefreshOnReturn(() => loadPage(true, null));
  // Older trips load by themselves when the end of the list comes into view.
  useEffect(() => {
    const el = endRef.current;
    if (!el || !cursor || preview) return;
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) loadPage(false, cursor); }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [cursor, preview, loadPage]);

  const dayKey = (d: string | Date) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Nicosia' });
  const today = dayKey(new Date()), yesterday = dayKey(new Date(Date.now() - 864e5));
  const dayLabel = (iso: string) => {
    const k = dayKey(iso);
    if (k === today) return t('driver.range.today');
    if (k === yesterday) return t('driver.trips.yesterday');
    const s = new Date(iso).toLocaleDateString(INTL_TAG[locale], { weekday: 'short', day: 'numeric', month: 'long', ...(k.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}), timeZone: 'Europe/Nicosia' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const groups: { key: string; label: string; trips: TripCard[] }[] = [];
  for (const it of items) {
    const k = dayKey(it.at);
    if (groups.at(-1)?.key !== k) groups.push({ key: k, label: dayLabel(it.at), trips: [] });
    groups.at(-1)!.trips.push(it);
  }

  return (
    <div className="space-y-3">
      {title && <h1 className="text-xl font-semibold">{t('driver.trips.title')}</h1>}
      {err && <div className="rounded-[12px] border border-danger/40 bg-danger/10 p-3 text-sm">{err} <button className="underline" onClick={() => loadPage(true, null)}>{t('driver.trips.retry')}</button></div>}
      {items.length === 0 && !loading && !err ? <p className="py-8 text-center text-sm text-muted">{t('driver.trips.empty')}</p> : (
        <div className="space-y-4" data-testid="trips-days">
          {groups.map((g) => (
            <section key={g.key} className="space-y-2">
              <h2 className="text-sm font-semibold text-muted" data-testid="trips-day">{g.label}</h2>
              {g.trips.map((x) => <TripRow key={x.bookingId + x.at} t={x} onClick={() => onOpen(x.bookingId)} />)}
            </section>
          ))}
        </div>
      )}
      {!preview && cursor && <div ref={endRef} className="py-3 text-center text-xs text-muted">{loading ? t('common.loading') : ''}</div>}
      {activeDetail && <TripDetailModal bookingId={activeDetail} apiBase={apiBase} onClose={onCloseDetail} onSettled={() => { onSettled(); loadPage(true, null); }} />}
    </div>
  );
}


interface Detail extends TripCard {
  timestamps: { assignedAt: string; endedAt: string | null; startedAt?: string | null; finishedAt?: string | null }; fareBreakdown: { label?: string; amountCents?: number }[] | null;
  releaseReason: string | null; settlement: { current: { revision: number; reportedFinalCents: number; currency: string; paymentReceived: boolean } | null; history: unknown[] } | null; canResume: boolean; canSettle: boolean;
  route?: { pickup: TripPt; stop: TripPt | null; dropoff: TripPt; path: [number, number][]; driven: boolean };
}
type TripPt = { lat: number; lng: number; label: string };


/** The whole route of a trip on a small map (2026-11-28, operator): A, the stop, B and the line — the GPS track when
 *  the ride was driven, otherwise the planned road route. */
export function TripRouteMap({ r }: { r: NonNullable<Detail['route']> }) {
  const { t } = useT();
  const markers = useMemo<MapMarker[]>(() => [
    { id: 'p', kind: 'pickup', lat: r.pickup.lat, lng: r.pickup.lng, label: r.pickup.label },
    ...(r.stop ? [{ id: 's', kind: 'stop' as const, lat: r.stop.lat, lng: r.stop.lng, label: r.stop.label }] : []),
    { id: 'd', kind: 'dropoff', lat: r.dropoff.lat, lng: r.dropoff.lng, label: r.dropoff.label },
  ], [r]);
  const line = useMemo(() => r.path.map(([la, ln]) => [ln, la] as [number, number]), [r]);
  return (
    <div className="space-y-1" data-testid="trip-route-map">
      <div className="h-56 overflow-hidden rounded-[12px] border border-edge">
        <AutoMapView markers={markers} route={line} fitRoute center={r.pickup} zoom={11} interactive fitPadding={{ top: 40, right: 40, bottom: 40, left: 40 }} className="h-full w-full" />
      </div>
      <div className="text-[11px] text-muted">{t(r.driven ? 'driver.detail.routeDriven' : 'driver.detail.routePlanned')}</div>
    </div>
  );
}


function TripDetailModal({ bookingId, apiBase, onClose, onSettled }: { bookingId: string; apiBase?: string; onClose: () => void; onSettled: () => void }) {
  const { t, tError, fmt, locale } = useT();
  const { money, dur, statusLabel, fareLabel, paymentLabel } = useDriverFmt();
  const [d, setD] = useState<Detail | null>(null);
  const [amount, setAmount] = useState('');
  const [received, setReceived] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => { try { setD(await api<Detail>(apiBase ? `${apiBase}/trip?id=${encodeURIComponent(bookingId)}` : `/driver/trips/${bookingId}`)); } catch (e) { setErr(e ? tError(e) : t('driver.detail.loadFailed')); } }, [bookingId, apiBase, t, tError]);
  useEffect(() => { load(); }, [load]);

  async function submitSettlement() {
    setBusy(true); setErr(null);
    const cents = Math.round(parseFloat(amount) * 100);
    if (!Number.isFinite(cents) || cents < 0) { setErr(t('driver.detail.invalidAmount')); setBusy(false); return; }
    try {
      await api(`/driver/bookings/${bookingId}/settlement`, { method: 'POST', body: { reportedFinalCents: cents, paymentReceived: received, ...(d?.settlement?.current ? { correctionReason: reason, expectedRevision: d.settlement.current.revision } : {}) } });
      setAmount(''); setReason(''); await load(); onSettled();
    } catch (e) { setErr(e instanceof ApiRequestError ? tError(e) : t('driver.detail.saveFailed')); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[16px] border border-edge bg-page p-4 sm:rounded-[16px]" onClick={(e) => e.stopPropagation()}>
        {/* The order number, large on top (2026-11-28, operator: «где пишется номер заказа»). */}
        <div className="mb-2 flex items-center justify-between"><span className="text-sm text-muted">{t('driver.detail.orderNo')} <span className="font-mono text-base font-semibold text-accent" data-testid="trip-ref">{d?.reference ?? '…'}</span></span><button onClick={onClose} className="text-muted">✕</button></div>
        {d?.route && <div className="mb-3"><TripRouteMap r={d.route} /></div>}
        {err && <p className="mb-2 text-sm text-danger">{err}</p>}
        {!d ? <p className="text-muted">{t('common.loading')}</p> : (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><span className="chip">{statusLabel(d.driverStatus)}</span>{d.car && <span className="text-xs text-muted">{d.car.label} · <span className="font-mono text-ink">{d.car.plate}</span></span>}</div>
            <div className="space-y-1"><div>{d.pickupLabel} → {d.dropoffLabel}</div><div className="text-xs text-muted">{d.vClass}</div></div>
            {/* The date of the trip (2026-11-29, operator: «а число?») — the day it started, else the day it was taken. */}
            <div className="font-semibold" data-testid="trip-date">{(() => { const x = new Date(d.timestamps.startedAt ?? d.timestamps.assignedAt).toLocaleDateString(INTL_TAG[locale], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Nicosia' }); return x.charAt(0).toUpperCase() + x.slice(1); })()}</div>
            {/* Start, time on the way, end (2026-11-29, operator) — no passenger count, no assignment time. */}
            {d.timestamps.startedAt && (
              <div className="grid grid-cols-3 gap-2 rounded-[12px] border border-edge bg-elevated p-3 text-center" data-testid="trip-times">
                <div><div className="text-[11px] text-muted">{t('driver.detail.started')}</div><div className="font-semibold">{fmt.time(d.timestamps.startedAt)}</div></div>
                <div><div className="text-[11px] text-muted">{t('driver.detail.onTheWay')}</div><div className="font-semibold">{d.timestamps.finishedAt ? dur(Math.max(0, Math.round((Date.parse(d.timestamps.finishedAt) - Date.parse(d.timestamps.startedAt)) / 1000))) : '…'}</div></div>
                <div><div className="text-[11px] text-muted">{t('driver.detail.finished')}</div><div className="font-semibold">{d.timestamps.finishedAt ? fmt.time(d.timestamps.finishedAt) : '—'}</div></div>
              </div>
            )}
            {d.releaseReason && <p className="text-xs text-muted">{t('driver.detail.released', { reason: d.releaseReason })}</p>}
            <div className="rounded-[12px] border border-edge bg-elevated p-3">
              <div className="flex items-center justify-between"><span className="text-muted">{t('driver.detail.fare')}</span><span className="font-medium">{d.fare.cents != null ? money(d.fare.cents, d.fare.currency) : fareLabel(d.fare.label)}</span></div>
              <div className="text-xs text-muted">{fareLabel(d.fare.label)}{d.payment ? t('driver.detail.paymentSuffix', { payment: paymentLabel(d.payment) }) : ''}</div>
              {d.settlement?.current && <div className="mt-1 text-xs text-muted">{d.settlement.current.paymentReceived ? t('driver.detail.reportedReceived', { rev: d.settlement.current.revision }) : t('driver.detail.reported', { rev: d.settlement.current.revision })}</div>}
            </div>
            {d.canResume && <a href="/driver" className="btn-primary block w-full text-center">{t('driver.detail.returnToTrip')}</a>}
            {d.canSettle && (
              <div className="rounded-[12px] border border-edge bg-elevated p-3">
                <p className="font-medium">{d.settlement?.current ? t('driver.detail.correctSettlement') : t('driver.detail.recordMetered')}</p>
                <p className="mb-2 text-xs text-muted">{t('driver.detail.settlementNote')}</p>
                <input inputMode="decimal" placeholder={t('driver.detail.amountPlaceholder')} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} className="w-full rounded-[10px] border border-edge bg-page px-3 py-2" />
                <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} /> {t('driver.detail.paymentReceived')}</label>
                {d.settlement?.current && <input placeholder={t('driver.detail.reasonPlaceholder')} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-2 w-full rounded-[10px] border border-edge bg-page px-3 py-2 text-xs" />}
                <button onClick={submitSettlement} disabled={busy || !amount} className="btn-primary mt-2 w-full">{busy ? t('driver.detail.saving') : t('driver.detail.save')}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
