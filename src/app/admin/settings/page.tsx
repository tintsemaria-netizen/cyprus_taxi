'use client';

import { useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';

export const dynamic = 'force-dynamic';

interface Settings {
  dispatcherDriverPhones?: boolean;
  dispatcherClientPhones?: boolean;
  operatorName: string | null;
  operatorAddress?: string | null;
  supportPhone: string | null;
  supportEmail: string | null;
  googleReviewUrl: string | null;
  scheduleMinMinutes: number;
  scheduleMaxDays: number;
  shareMinMinutes: number;
  shareSlotMinutes: number;
  pairReplanMaxLateMin?: number;
  shareTimeMode: 'DEPART' | 'ARRIVE';
  shareBoardHideMinutes: number;
  minStopDistanceMeters: number;
  serviceAreaPolygon: { lat: number; lng: number }[];
}

export default function Page() {
  return <StaffShell roles={['ADMIN']}>{(me) => <SettingsForm owner={!!me.isOwner} />}</StaffShell>;
}

function SettingsForm({ owner }: { owner: boolean }) {
  const { t } = useT();
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Settings>('/admin/settings').then(setS).catch(() => {}); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setBusy(true);
    setMsg(null);
    try {
      await api('/admin/settings', {
        method: 'PATCH',
        body: {
          operatorName: s.operatorName || null,
          operatorAddress: s.operatorAddress?.trim() || null,
          supportPhone: s.supportPhone || null,
          supportEmail: s.supportEmail || null,
          googleReviewUrl: s.googleReviewUrl?.trim() || null,
          scheduleMinMinutes: Number(s.scheduleMinMinutes),
          scheduleMaxDays: Number(s.scheduleMaxDays),
          shareMinMinutes: Number(s.shareMinMinutes),
          shareSlotMinutes: Number(s.shareSlotMinutes),
          shareTimeMode: s.shareTimeMode ?? 'DEPART',
          shareBoardHideMinutes: Number(s.shareBoardHideMinutes),
          pairReplanMaxLateMin: Number(s.pairReplanMaxLateMin ?? 15),
          minStopDistanceMeters: Number(s.minStopDistanceMeters),
        },
      });
      setMsg(t('staff.settings.saved'));
    } catch (e) {
      if (e instanceof ApiRequestError) setMsg(e.body.message);
    } finally {
      setBusy(false);
    }
  }

  if (!s) return <div className="p-8 text-muted">{t('staff.settings.loading')}</div>;

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <h1 className="text-xl font-bold">{t('staff.settings.title')}</h1>
      <p className="mt-1 text-sm text-muted">{t('staff.settings.sub')}</p>
      {msg && <p className="mt-3 rounded-[12px] border border-accent/40 bg-accent/10 px-3 py-2 text-sm">{msg}</p>}
      <form onSubmit={save} className="card mt-4 space-y-4 p-4">
        <Row label={t('staff.settings.operator')}><input className="field" value={s.operatorName ?? ''} onChange={(e) => setS({ ...s, operatorName: e.target.value })} placeholder={t('staff.settings.operatorPh')} /></Row>
        <Row label={t('staff.settings.operatorAddress')}><input className="field" value={s.operatorAddress ?? ''} onChange={(e) => setS({ ...s, operatorAddress: e.target.value })} placeholder={t('staff.settings.operatorAddressPh')} /></Row>
        <Row label={t('staff.settings.supportPhone')}><input className="field" value={s.supportPhone ?? ''} onChange={(e) => setS({ ...s, supportPhone: e.target.value })} placeholder={t('staff.settings.hiddenPh')} /></Row>
        <Row label={t('staff.settings.supportEmail')}><input className="field" value={s.supportEmail ?? ''} onChange={(e) => setS({ ...s, supportEmail: e.target.value })} placeholder={t('staff.settings.hiddenPh')} /></Row>
        <Row label={t('staff.settings.googleReview')}><input className="field" value={s.googleReviewUrl ?? ''} onChange={(e) => setS({ ...s, googleReviewUrl: e.target.value })} placeholder={t('staff.settings.googleReviewPh')} /></Row>
        <div className="grid grid-cols-3 gap-3">
          <Row label={t('staff.settings.schedMin')}><input type="number" className="field" value={s.scheduleMinMinutes} onChange={(e) => setS({ ...s, scheduleMinMinutes: Number(e.target.value) })} /></Row>
          {/* «Попутчик» arrival windows (2026-11-24): the passenger picks one of these, so co-riders meet. */}
          {/* 2026-11-25: departure hours (new) or the saved «Образец ПП: время прибытия». */}
          <Row label={t('staff.settings.shareMode')}>
            <select className="field" value={s.shareTimeMode ?? 'DEPART'} onChange={(e) => setS({ ...s, shareTimeMode: e.target.value as 'DEPART' | 'ARRIVE' })} data-testid="set-share-mode">
              <option value="DEPART">{t('staff.settings.shareModeDepart')}</option>
              <option value="ARRIVE">{t('staff.settings.shareModeArrive')}</option>
            </select>
          </Row>
          <Row label={t('staff.settings.shareSlot')}>
            <select className="field" value={s.shareSlotMinutes ?? 60} onChange={(e) => setS({ ...s, shareSlotMinutes: Number(e.target.value) })} data-testid="set-share-slot">
              {[30, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{t('staff.settings.shareSlotOpt', { m })}</option>)}
            </select>
          </Row>
          {/* A pre-booked pair re-planned from the car (2026-11-30): how much later a drop-off may get. */}
          <Row label={t('staff.settings.pairLate')}><input type="number" min={0} max={30} className="field" value={s.pairReplanMaxLateMin ?? 15} onChange={(e) => setS({ ...s, pairReplanMaxLateMin: Number(e.target.value) })} data-testid="set-pair-late" /></Row>
          <Row label={t('staff.settings.shareMin')}><input type="number" className="field" value={s.shareMinMinutes} onChange={(e) => setS({ ...s, shareMinMinutes: Number(e.target.value) })} data-testid="set-share-min" /></Row>
          <Row label={t('staff.settings.schedMax')}><input type="number" className="field" value={s.scheduleMaxDays} onChange={(e) => setS({ ...s, scheduleMaxDays: Number(e.target.value) })} /></Row>
          <Row label={t('staff.settings.minStop')}><input type="number" className="field" value={s.minStopDistanceMeters} onChange={(e) => setS({ ...s, minStopDistanceMeters: Number(e.target.value) })} /></Row>
        </div>
        {/* Phones a dispatcher sees in full (2026-11-29, operator): only the superadmin sees and changes this; saved at once. */}
        {owner && (
          <div className="rounded-[12px] border border-edge p-3" data-testid="set-dispatcher-phones">
            <div className="text-sm font-semibold">{t('staff.settings.dispPhones')}</div>
            <p className="mt-0.5 text-xs text-muted">{t('staff.settings.dispPhonesHint')}</p>
            {(['dispatcherDriverPhones', 'dispatcherClientPhones'] as const).map((k) => (
              <label key={k} className="mt-2 flex items-center justify-between gap-3 text-sm">
                <span>{t(k === 'dispatcherDriverPhones' ? 'staff.settings.dispDriverPhones' : 'staff.settings.dispClientPhones')}</span>
                <input type="checkbox" className="h-5 w-5 accent-[#C8FF46]" checked={!!s[k]} data-testid={`set-${k}`}
                  onChange={(e) => { const v = e.target.checked; setS({ ...s, [k]: v }); void api('/admin/settings', { method: 'PATCH', body: { [k]: v } }).catch(() => setS((o) => (o ? { ...o, [k]: !v } : o))); }} />
              </label>
            ))}
          </div>
        )}
        <Row label={t('staff.settings.area')}>
          <p className="text-xs text-muted">{t('staff.settings.areaNote', { n: s.serviceAreaPolygon.length })}</p>
        </Row>
        <button className="btn-primary" disabled={busy}>{busy ? t('staff.settings.saving') : t('staff.settings.save')}</button>
      </form>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
