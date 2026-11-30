'use client';

// «Выплаты картой» (2026-11-30, operator): the fleet owner receives the card money of his drivers' trips. Cash stays
// with the driver. A driver outside the fleet driving one of its cars (by the owner's permission) gets his own card
// money — listed separately, for information. The owner's IBAN for the payouts is kept here.
import { useCallback, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { BackArrow } from '@/components/BackArrow';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { usePeriod, PeriodPicker } from '@/components/reports/PeriodFigures';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';
import { formatIban } from '@/lib/iban';

export const dynamic = 'force-dynamic';

interface Row { driverId: string; name: string; trips: number; totalCents: number; cashCents: number; cardCents: number }
interface View { totals: { trips: number; totalCents: number; cashCents: number; cardCents: number }; drivers: Row[]; guests: Row[]; payTo: { iban: string | null; ibanHolder: string | null } }

export default function Page() {
  return <StaffShell roles={['FLEET_OWNER', 'DRIVER']}>{() => <Payouts />}</StaffShell>;
}

function Payouts() {
  const { t, fmt } = useT();
  const per = usePeriod();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState(false);
  const [pay, setPay] = useState<{ iban: string; holder: string } | null>(null);
  const [payMsg, setPayMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    setErr(false);
    try {
      const r = await api<View>(`/fleet/payouts?from=${per.from}&to=${per.to}`);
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
    try { await api('/fleet/payouts', { method: 'PATCH', body: { iban: pay.iban, ibanHolder: pay.holder } }); setPayMsg({ ok: true, text: t('staff.fleetPay.saved') }); }
    catch (e) { setPayMsg({ ok: false, text: e instanceof ApiRequestError && e.body.fieldErrors?.iban ? t('staff.fleetPay.badIban') : t('staff.fleetPay.failed') }); }
  }

  const line = (r: Row, guest = false) => (
    <a key={r.driverId} href={guest ? undefined : `/fleet/drivers/${r.driverId}`} className="flex items-center gap-3 p-3 text-sm" data-testid={guest ? 'pay-guest' : 'pay-driver'}>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{r.name}</div>
        <div className="text-xs text-muted">{t('staff.fleetPay.rowLine', { trips: r.trips, cash: money(r.cashCents), total: money(r.totalCents) })}</div>
      </div>
      <div className="shrink-0 text-end">
        <div className={`font-bold tabular-nums ${guest ? 'text-muted' : 'text-accent'}`}>💳 {money(r.cardCents)}</div>
        <div className="text-[11px] text-muted">{guest ? t('staff.fleetPay.toDriver') : t('staff.fleetPay.toYou')}</div>
      </div>
    </a>
  );

  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6" data-testid="fleet-payouts">
      <div className="flex items-center gap-1">
        <BackArrow fallback="/fleet" className="-ms-2" />
        <h1 className="min-w-0 truncate text-xl font-bold">{t('staff.fleetPay.title')}</h1>
      </div>
      <p className="mt-1 text-sm text-muted">{t('staff.fleetPay.rule')}</p>
      <div className="mt-3 space-y-3"><PeriodPicker p={per} /></div>
      {err && <p className="mt-3 text-sm text-danger">{t('staff.fleetPay.failed')}</p>}
      {v && (
        <>
          <div className="card mt-3 p-4" data-testid="pay-total">
            <div className="text-xs text-muted">{t('staff.fleetPay.owed')}</div>
            <div className="text-3xl font-bold tabular-nums text-accent">{money(v.totals.cardCents)}</div>
            <div className="text-xs text-muted">{t('staff.fleetPay.totalLine', { trips: v.totals.trips, total: money(v.totals.totalCents), cash: money(v.totals.cashCents) })}</div>
            {v.totals.cardCents === 0 && <p className="mt-2 text-[11px] text-muted">{t('staff.fleetPay.noCardYet')}</p>}
          </div>
          <h2 className="mt-4 text-sm font-semibold">{t('staff.fleetPay.yourDrivers')}</h2>
          <div className="card mt-2 divide-y divide-edge">
            {v.drivers.length === 0 ? <p className="p-3 text-sm text-muted">{t('staff.fleetPay.none')}</p> : v.drivers.map((r) => line(r))}
          </div>
          {v.guests.length > 0 && (
            <>
              <h2 className="mt-4 text-sm font-semibold">{t('staff.fleetPay.guests')}</h2>
              <p className="text-xs text-muted">{t('staff.fleetPay.guestsHint')}</p>
              <div className="card mt-2 divide-y divide-edge">{v.guests.map((r) => line(r, true))}</div>
            </>
          )}
        </>
      )}
      {pay && (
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
