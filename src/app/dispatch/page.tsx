'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import AutoMapView, { MapMarker } from '@/components/AutoMapView';
import { StatusBadge } from '@/components/staff/StatusBadge';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { statusLabel } from '@/components/staff/StatusBadge';

export const dynamic = 'force-dynamic';

interface QueueRow {
  id: string;
  reference: string;
  status: string;
  vClass: string;
  passengerCount: number;
  pickupLabel: string;
  dropoffLabel: string;
  scheduledAt: string | null;
  arrive?: { from: string; by: string } | null;
  createdAt: string;
  assignedDriver: string | null;
  dueSoon: boolean;
  gpsGap?: { kind: string; since: string } | null;
}
interface FleetVehicle { driverId: string; name: string; plate: string | null; lat: number; lng: number; freshness: string; booking: { reference: string; status: string } | null; }

const STATUSES = ['', 'REQUESTED', 'ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELED'];

export default function DispatchPage() {
  return (
    <StaffShell roles={['ADMIN', 'DISPATCHER']}>
      {() => <Dispatch />}
    </StaffShell>
  );
}

function Dispatch() {
  const { t, fmt } = useT();
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [fleet, setFleet] = useState<FleetVehicle[]>([]);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'list' | 'map'>('list');
  const [stale, setStale] = useState(false);
  const qref = useRef(q);
  qref.current = q;

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (qref.current) params.set('q', qref.current);
      const [queue, fl] = await Promise.all([
        api<{ bookings: QueueRow[] }>(`/dispatch/bookings?${params.toString()}`),
        api<{ vehicles: FleetVehicle[] }>(`/dispatch/fleet`),
      ]);
      setRows(queue.bookings);
      setFleet(fl.vehicles);
      setStale(false);
    } catch {
      setStale(true);
    }
  }, [status]);

  useEffect(() => {
    load();
    const iv = setInterval(() => document.visibilityState === 'visible' && load(), 5000);
    return () => clearInterval(iv);
  }, [load]);

  const markers: MapMarker[] = fleet.map((f) => ({ id: f.driverId, lat: f.lat, lng: f.lng, kind: 'vehicle', label: f.plate ? `${f.plate} · ${f.name}` : f.name, tag: f.plate ?? f.name, busy: !!f.booking, stale: f.freshness !== 'fresh' }));

  return (
    <div className="grid h-[calc(100dvh-49px-env(safe-area-inset-top))] grid-cols-1 lg:grid-cols-[minmax(380px,460px)_1fr]">
      {/* Queue column */}
      <div className={`flex flex-col border-e border-edge ${tab === 'map' ? 'hidden lg:flex' : 'flex'}`}>
        <div className="border-b border-edge p-3">
          <div className="flex items-center justify-between">
            <h1 className="font-semibold">{t('staff.dispatch.title')}</h1>
            {stale && <span className="chip !text-warn">{t('staff.dispatch.reconnecting')}</span>}
            <button className="chip lg:hidden" onClick={() => setTab('map')}>{t('staff.dispatch.map')}</button>
          </div>
          <div className="mt-2 flex gap-2">
            <input className="field !min-h-0 !py-2 text-sm" placeholder={t('staff.dispatch.search')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
            <select className="field !min-h-0 !w-auto !py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s ? statusLabel(t, s) : t('staff.all')}</option>)}
            </select>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {rows.length === 0 && <p className="p-6 text-center text-sm text-muted">{t('staff.dispatch.empty')}</p>}
          {rows.map((b) => (
            <a key={b.id} href={`/dispatch/bookings/${b.id}`} className="block border-b border-edge/60 p-3 hover:bg-panel">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm text-accent">{b.reference}</span>
                <StatusBadge status={b.status} />
              </div>
              <div className="mt-1 text-sm">{b.pickupLabel} <span className="text-muted">→</span> {b.dropoffLabel}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="chip">{b.vClass} · {b.passengerCount}p</span>
                {b.scheduledAt ? <span className={`chip ${b.dueSoon ? '!text-warn !border-warn/40' : ''}`}>⏱ {fmt.dateTime(b.scheduledAt)}{b.dueSoon ? t('staff.dispatch.dueSoon') : ''}</span> : <span className="chip">{t('staff.dispatch.immediate')}</span>}
                {b.arrive && <span className="chip !border-accent/50 !text-accent" data-testid="arrive-chip">🏁 {t('staff.booking.arrive', { from: fmt.time(b.arrive.from), to: fmt.time(b.arrive.by) })}</span>}
                {/* Live «нет GPS» (2026-11-30): only while the driver's GPS is lost; afterwards a record on the ride. */}
                {b.gpsGap && <span className="chip !border-danger/50 !text-danger" data-testid="gps-gap-chip">📡 {t(b.gpsGap.kind === 'OFF' ? 'staff.gps.liveOff' : 'staff.gps.liveSilent', { time: fmt.time(b.gpsGap.since) })}</span>}
                {b.assignedDriver ? <span className="chip !text-accent">👤 {b.assignedDriver}</span> : b.status === 'REQUESTED' ? <span className="chip !text-warn !border-warn/40">{t('staff.dispatch.unassigned')}</span> : null}
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Fleet map */}
      <div className={`relative ${tab === 'list' ? 'hidden lg:block' : 'block'}`}>
        <AutoMapView markers={markers} center={{ lat: 34.92, lng: 33.2 }} zoom={9} interactive className="h-full w-full" />
        <button className="chip absolute start-3 top-3 z-10 lg:hidden" onClick={() => setTab('list')}>{t('staff.dispatch.list')}</button>
        <div className="absolute end-3 top-3 z-10 chip !bg-page/90">{t('staff.dispatch.onDuty', { n: fleet.length })}</div>
      </div>
    </div>
  );
}

