'use client';

// «Выплаты картой» (2026-11-30, operator): the fleet owner receives the card money of his drivers' trips. Cash stays
// with the driver. A driver outside the fleet driving one of its cars (by the owner's permission) gets his own card
// money — listed separately, for information. ONE screen for the fleet owner (/fleet/payouts: his IBAN) and the admin
// (/admin/fleets/<id>/payouts: the superadmin marks payouts as paid). Reports are one tool (2026-11-20).
import { useCallback, useEffect, useState } from 'react';
import { BackArrow } from '@/components/BackArrow';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { usePeriod, PeriodPicker } from '@/components/reports/PeriodFigures';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';
import { formatIban } from '@/lib/iban';
import { NotifyToggle } from '@/components/NotifyToggle';

interface Row { driverId: string; name: string; trips: number; totalCents: number; cashCents: number; cardCents: number }
interface Paid { id: string; fromDay: string; toDay: string; amountCents: number; paidAt: string; note: string | null; auto: boolean }
interface View { fleet?: { name: string }; canMark?: boolean; paid: Paid[]; paidCents: number; fromDay: string; lastDay: string; totals: { trips: number; totalCents: number; cashCents: number; cardCents: number }; drivers: Row[]; guests: Row[]; payTo: { iban: string | null; ibanHolder: string | null } }

export function FleetPayoutsView({ apiBase, backHref, admin = false, pushUrl }: { apiBase: string; backHref: string; admin?: boolean; pushUrl?: string }) {
  const { t, fmt } = useT();
  const [mark, setMark] = useState<{ amount: string; from: string; to: string; note: string } | null>(null);
  const [markMsg, setMarkMsg] = useState<string | null>(null);
  const per = usePeriod();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState(false);
  const [pay, setPay] = useState<{ iban: string; holder: string } | null>(null);
  const [payMsg, setPayMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    setErr(false);
    try {
      const r = await api<View>(`${apiBase}?from=${per.from}&to=${per.to}`);
      setV(r);
      setPay((p) => p ?? { iban: r.payTo.iban ? formatIban(r.payTo.iban) : '', holder: r.payTo.ibanHolder ?? '' });
    } catch { setErr(true); }
  }, [per.from, per.to]);
  useEffect(() => { void load(); }, [load]);
  useRefreshOnReturn(load);
  const money = (c: number) => fmt.money(c);

  async function savePay() {
    if (!pay) return;
    setPayMsg(null);
    try { await api(apiBase, { method: 'PATCH', body: { iban: pay.iban, ibanHolder: pay.holder } }); setPayMsg({ ok: true, text: t('staff.fleetPay.saved') }); }
    catch (e) { setPayMsg({ ok: false, text: e instanceof ApiRequestError && e.body.fieldErrors?.iban ? t('staff.fleetPay.badIban') : t('staff.fleetPay.failed') }); }
  }

  async function saveMark() {
    if (!mark) return;
    setMarkMsg(null);
    const cents = Math.round(Number(mark.amount.replace(',', '.')) * 100);
    if (!Number.isFinite(cents) || cents < 1) { setMarkMsg(t('staff.fleetPay.badAmount')); return; }
    try { await api(apiBase, { method: 'POST', body: { fromDay: mark.from, toDay: mark.to, amountCents: cents, note: mark.note } }); setMark(null); await load(); }
    catch { setMarkMsg(t('staff.fleetPay.failed')); }
  }
  async function voidMark(p: Paid) {
    if (!window.confirm(t('staff.fleetPay.voidConfirm', { amount: money(p.amountCents) }))) return;
    await api(`${apiBase}/${p.id}`, { method: 'DELETE' }).catch(() => null);
    await load();
  }
  const dayShort = (k: string) => fmt.date(`${k}T12:00:00Z`);
  const left = v ? Math.max(0, v.totals.cardCents - v.paidCents) : 0;

  const line = (r: Row, guest = false) => (
    <a key={r.driverId} href={guest && !admin ? undefined : `${admin ? '/admin/drivers' : '/fleet/drivers'}/${r.driverId}`} className="flex items-center gap-3 p-3 text-sm" data-testid={guest ? 'pay-guest' : 'pay-driver'}>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{r.name}</div>
        <div className="text-xs text-muted">{t('staff.fleetPay.rowLine', { trips: r.trips, cash: money(r.cashCents), total: money(r.totalCents) })}</div>
      </div>
      <div className="shrink-0 text-end">
        <div className={`font-bold tabular-nums ${guest ? 'text-muted' : 'text-accent'}`}>💳 {money(r.cardCents)}</div>
        <div className="text-[11px] text-muted">{guest ? t('staff.fleetPay.toDriver') : (admin ? t('staff.fleetPay.toFleet') : t('staff.fleetPay.toYou'))}</div>
      </div>
    </a>
  );

  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6" data-testid="fleet-payouts">
      <div className="flex items-center gap-1">
        <BackArrow fallback={backHref} className="-ms-2" />
        <h1 className="min-w-0 truncate text-xl font-bold">{t('staff.fleetPay.title')}{v?.fleet ? ` · ${v.fleet.name}` : ''}</h1>
      </div>
      <p className="mt-1 text-sm text-muted">{admin ? t('staff.fleetPay.ruleAdmin') : t('staff.fleetPay.rule')}</p>
      {/* «Вам выплатили» push (2026-11-30): the owner turns it on here. */}
      {pushUrl && <div className="mt-2 flex items-center justify-between gap-2 rounded-[12px] border border-edge px-3 py-2 text-xs" data-testid="pay-push"><span className="text-muted">🔔 {t('staff.fleetPay.pushHint')}</span><NotifyToggle pushUrl={pushUrl} /></div>}
      <div className="mt-3 space-y-3"><PeriodPicker p={per} /></div>
      {err && <p className="mt-3 text-sm text-danger">{t('staff.fleetPay.failed')}</p>}
      {v && (
        <>
          <div className="card mt-3 p-4" data-testid="pay-total">
            <div className="text-xs text-muted">{admin ? t('staff.fleetPay.owedAdmin') : t('staff.fleetPay.owed')}</div>
            <div className="text-3xl font-bold tabular-nums text-accent">{money(v.totals.cardCents)}</div>
            <div className="text-xs text-muted">{t('staff.fleetPay.totalLine', { trips: v.totals.trips, total: money(v.totals.totalCents), cash: money(v.totals.cashCents) })}</div>
            {v.totals.cardCents === 0 && <p className="mt-2 text-[11px] text-muted">{t('staff.fleetPay.noCardYet')}</p>}
            {/* «Выплачено» (2026-11-30): marked by the superadmin, seen by the owner. */}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-edge pt-2 text-sm" data-testid="pay-paid">
              <div><div className="text-[11px] text-muted">{t('staff.fleetPay.paid')}</div><div className="font-semibold tabular-nums">{money(v.paidCents)}</div></div>
              <div><div className="text-[11px] text-muted">{t('staff.fleetPay.left')}</div><div className={`font-semibold tabular-nums ${left > 0 ? 'text-warn' : ''}`}>{money(left)}</div></div>
            </div>
          </div>
          {v.paid.length > 0 && (
            <div className="card mt-2 divide-y divide-edge" data-testid="pay-marks">
              {v.paid.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-3 text-sm" data-testid="pay-mark">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">✓ {money(p.amountCents)} <span className="text-xs font-normal text-muted">· {dayShort(p.fromDay)} — {dayShort(p.toDay)}</span>
                      <span className="ms-1 rounded-full bg-elevated px-1.5 py-0.5 text-[10px] text-muted">{p.auto ? `↻ ${t('staff.fleetPay.auto')}` : `✎ ${t('staff.fleetPay.manual')}`}</span></div>
                    <div className="text-xs text-muted">{t('staff.fleetPay.paidOn', { date: fmt.date(p.paidAt) })}{p.note ? ` · ${p.note}` : ''}</div>
                  </div>
                  {v.canMark && <button type="button" className="shrink-0 text-xs text-danger" onClick={() => void voidMark(p)}>{t('staff.fleetPay.void')}</button>}
                </div>
              ))}
            </div>
          )}
          {v.canMark && !mark && <button type="button" className="btn-primary mt-2 w-full" onClick={() => setMark({ amount: (left / 100).toFixed(2), from: v.fromDay, to: v.lastDay, note: '' })} data-testid="pay-mark-open">✓ {t('staff.fleetPay.mark')}</button>}
          {v.canMark && mark && (
            <div className="card mt-2 space-y-2 p-4" data-testid="pay-mark-form">
              <div className="text-sm font-semibold">{t('staff.fleetPay.mark')}</div>
              <label className="block text-xs text-muted">{t('staff.fleetPay.amount')}<input className="field mt-1" inputMode="decimal" value={mark.amount} onChange={(e) => setMark({ ...mark, amount: e.target.value })} data-testid="pay-mark-amount" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-muted">{t('driver.books.from')}<input type="date" className="field mt-1" value={mark.from} max={mark.to} onChange={(e) => e.target.value && setMark({ ...mark, from: e.target.value })} /></label>
                <label className="text-xs text-muted">{t('driver.books.to')}<input type="date" className="field mt-1" value={mark.to} min={mark.from} onChange={(e) => e.target.value && setMark({ ...mark, to: e.target.value })} /></label>
              </div>
              <label className="block text-xs text-muted">{t('staff.fleetPay.note')}<input className="field mt-1" value={mark.note} onChange={(e) => setMark({ ...mark, note: e.target.value })} placeholder={t('staff.fleetPay.notePh')} /></label>
              {markMsg && <p className="text-xs text-danger">{markMsg}</p>}
              <div className="flex gap-2">
                <button type="button" className="btn-ghost !min-h-[44px] !py-2 text-sm" onClick={() => setMark(null)}>{t('staff.acc.form.cancel')}</button>
                <button type="button" className="btn-primary !min-h-[44px] flex-1 !py-2 text-sm" onClick={() => void saveMark()} data-testid="pay-mark-save">{t('staff.fleetPay.markSave')}</button>
              </div>
            </div>
          )}
          <h2 className="mt-4 text-sm font-semibold">{admin ? t('staff.fleetPay.fleetDrivers') : t('staff.fleetPay.yourDrivers')}</h2>
          <div className="card mt-2 divide-y divide-edge">
            {v.drivers.length === 0 ? <p className="p-3 text-sm text-muted">{t('staff.fleetPay.none')}</p> : v.drivers.map((r) => line(r))}
          </div>
          {v.guests.length > 0 && (
            <>
              <h2 className="mt-4 text-sm font-semibold">{admin ? t('staff.fleetPay.guestsAdmin') : t('staff.fleetPay.guests')}</h2>
              <p className="text-xs text-muted">{admin ? t('staff.fleetPay.guestsHintAdmin') : t('staff.fleetPay.guestsHint')}</p>
              <div className="card mt-2 divide-y divide-edge">{v.guests.map((r) => line(r, true))}</div>
            </>
          )}
        </>
      )}
      {admin && v && (
        <div className="card mt-4 space-y-1 p-4 text-sm" data-testid="pay-iban">
          <div className="font-semibold">{t('staff.fleetPay.payToAdmin')}</div>
          <div className="font-mono" dir="ltr">{v.payTo.iban ? formatIban(v.payTo.iban) : '—'}</div>
          <div className="text-xs text-muted">{v.payTo.ibanHolder ?? t('staff.fleetPay.noIban')}</div>
        </div>
      )}
      {pay && !admin && (
        <div className="card mt-4 space-y-2 p-4" data-testid="pay-iban">
          <div className="text-sm font-semibold">{t('staff.fleetPay.payTo')}</div>
          <p className="text-xs text-muted">{t('staff.fleetPay.payToHint')}</p>
          <input className="field font-mono" dir="ltr" autoCapitalize="characters" placeholder="CY17 0020 0128 0000 0012 0052 7600" value={pay.iban} onChange={(e) => setPay({ ...pay, iban: e.target.value })} />
          <input className="field" placeholder={t('staff.fleetPay.holder')} value={pay.holder} onChange={(e) => setPay({ ...pay, holder: e.target.value })} />
          {payMsg && <p className={`text-xs ${payMsg.ok ? 'text-accent' : 'text-danger'}`} role="status">{payMsg.text}</p>}
          <button type="button" className="btn-secondary w-full" onClick={() => void savePay()}>{t('staff.fleetPay.save')}</button>
        </div>
      )}
    </div>
  );
}
