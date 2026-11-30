'use client';

// A driver's figures for a period the reader chooses (2026-11-30, operator: «бухгалтер сам выбирает периоды»).
// Month / quarter / year / own dates, ‹ › to move. Built on the SAME shared report functions as the driver's,
// the admin's and the fleet owner's earnings screens (reports are one tool, 2026-11-20): earnings (custom window),
// the monthly statement and the CSV. First used by the driver's accountant (/accountant).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api-client';
import { useT, useLocale } from '@/i18n/I18nProvider';
import { INTL_TAG, type Locale } from '@/i18n/config';
import { MonthlyStatement } from './MonthlyStatement';

type Kind = 'month' | 'quarter' | 'year' | 'custom';
interface Cur { currency: string; completedTrips: number; recordedEarningsCents: number; pendingFinalTrips: number; cashCents?: number; cardCents?: number; cardToFleetCents?: number }
interface Data { summary: { byCurrency: Cur[]; completedTrips: number; pendingFinalTrips: number; onlineSeconds: number }; daily: { day: string; recordedEarningsCents: number; completedTrips: number; currency: string }[] }

const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Nicosia' }).format(new Date());
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12
const addDays = (k: string, d: number) => new Date(Date.parse(`${k}T12:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

/** The first and last day of a period. `at` = any day inside it. */
function bounds(kind: Kind, at: string, custom: [string, string]): [string, string] {
  const y = Number(at.slice(0, 4)), m = Number(at.slice(5, 7));
  if (kind === 'month') return [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-${lastDay(y, m)}`];
  if (kind === 'quarter') { const q0 = Math.floor((m - 1) / 3) * 3 + 1; return [`${y}-${pad(q0)}-01`, `${y}-${pad(q0 + 2)}-${lastDay(y, q0 + 2)}`]; }
  if (kind === 'year') return [`${y}-01-01`, `${y}-12-31`];
  return custom;
}
function shift(kind: Kind, at: string, by: number): string {
  const y = Number(at.slice(0, 4)), m = Number(at.slice(5, 7));
  if (kind === 'year') return `${y + by}-01-15`;
  const step = kind === 'quarter' ? 3 : 1;
  const d = new Date(Date.UTC(y, m - 1 + by * step, 15));
  return d.toISOString().slice(0, 10);
}

/** The chosen period (month / quarter / year / own dates) — shared by every «choose your period» report (2026-11-30). */
export function usePeriod() {
  const today = todayKey();
  const [kind, setKind] = useState<Kind>('month');
  const [at, setAt] = useState(today);
  const [custom, setCustom] = useState<[string, string]>([`${today.slice(0, 7)}-01`, today]);
  const [from, to] = useMemo(() => bounds(kind, at, custom), [kind, at, custom]);
  return { kind, setKind, at, setAt, custom, setCustom, from, to, today };
}

export function PeriodPicker({ p }: { p: ReturnType<typeof usePeriod> }) {
  const { t } = useT();
  const locale = useLocale() as Locale;
  const tag = INTL_TAG[locale] ?? 'en-GB';
  const { kind, setKind, at, setAt, custom, setCustom, from, to, today } = p;
  const fmtDay = (k: string) => new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${k}T12:00:00Z`));
  const label = kind === 'month'
    ? (() => { const x = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${from}T12:00:00Z`)); return x.charAt(0).toLocaleUpperCase(tag) + x.slice(1); })()
    : kind === 'quarter' ? `Q${Math.floor((Number(from.slice(5, 7)) - 1) / 3) + 1} ${from.slice(0, 4)}`
    : kind === 'year' ? from.slice(0, 4) : `${fmtDay(from)} — ${fmtDay(to)}`;
  return (
    <>
      <div className="flex gap-1 rounded-[12px] border border-edge bg-elevated p-1">
        {(['month', 'quarter', 'year', 'custom'] as Kind[]).map((k) => (
          <button key={k} type="button" onClick={() => { setKind(k); if (k !== 'custom') setAt(today); }} data-testid={`pf-${k}`}
            className={`flex-1 rounded-[9px] px-2 py-2 text-sm font-medium ${kind === k ? 'bg-accent text-[#0d1608]' : 'text-muted'}`}>{t(`driver.books.${k}`)}</button>
        ))}
      </div>
      {kind === 'custom' ? (
        <div className="grid grid-cols-2 gap-2" data-testid="pf-dates">
          <label className="text-xs text-muted">{t('driver.books.from')}<input type="date" className="field mt-1" value={custom[0]} max={custom[1]} onChange={(e) => e.target.value && setCustom([e.target.value, custom[1]])} data-testid="pf-from" /></label>
          <label className="text-xs text-muted">{t('driver.books.to')}<input type="date" className="field mt-1" value={custom[1]} min={custom[0]} onChange={(e) => e.target.value && setCustom([custom[0], e.target.value])} data-testid="pf-to" /></label>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-sm" onClick={() => setAt(shift(kind, at, -1))} aria-label="‹" data-testid="pf-prev">‹</button>
          <span className="text-sm font-semibold" data-testid="pf-label">{label}</span>
          <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-sm disabled:opacity-30" disabled={to >= today} onClick={() => setAt(shift(kind, at, 1))} aria-label="›" data-testid="pf-next">›</button>
        </div>
      )}
      {kind === 'custom' && addDays(custom[0], 366) <= custom[1] && <p className="text-xs text-warn">{t('driver.books.maxYear')}</p>}
    </>
  );
}

export function PeriodFigures({ base, headers, commissionPct = 0 }: { base: string; headers?: Record<string, string>; commissionPct?: number }) {
  const { t, tp } = useT();
  const locale = useLocale() as Locale;
  const tag = INTL_TAG[locale] ?? 'en-GB';
  const per = usePeriod();
  const { from, to } = per;
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const [statement, setStatement] = useState(false);

  const load = useCallback(async () => {
    setErr(false); setData(null);
    try { setData(await api<Data>(`${base}/earnings?range=custom&from=${from}&to=${to}`, headers ? { headers } : {})); } catch { setErr(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, from, to]);
  useEffect(() => { void load(); }, [load]);

  const money = (c: number, cur = 'EUR') => new Intl.NumberFormat(tag, { style: 'currency', currency: cur }).format(c / 100);
  const fmtDay = (k: string, year = false) => new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${k}T12:00:00Z`));
  async function downloadCsv() {
    const res = await fetch(`/api/v1${base}/export?range=custom&from=${from}&to=${to}`, { headers: headers ?? {}, credentials: 'same-origin' });
    if (!res.ok) { setErr(true); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = `il-y-${from}_${to}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  if (statement) return <MonthlyStatement path={`${base}/monthly`} headers={headers} onClose={() => setStatement(false)} />;
  const eur = data?.summary.byCurrency.find((c) => c.currency === 'EUR');
  const totalEur = eur?.recordedEarningsCents ?? 0;
  const days = (data?.daily ?? []).filter((d) => d.completedTrips > 0);

  return (
    <div className="space-y-3" data-testid="period-figures">
      <PeriodPicker p={per} />
      {err && <p className="text-sm text-danger">{t('driver.detail.loadFailed')} <button type="button" className="underline" onClick={() => void load()}>{t('driver.trips.retry')}</button></p>}
      {!data && !err && <p className="text-sm text-muted">{t('common.loading')}</p>}
      {data && (
        <>
          <div className="card p-4" data-testid="pf-total">
            <div className="text-xs text-muted">{t('driver.statement.earned')}</div>
            <div className="text-3xl font-bold text-accent tabular-nums">{money(totalEur)}</div>
            <div className="text-xs text-muted">{tp('driver.earnings.trips', data.summary.completedTrips)}{data.summary.pendingFinalTrips > 0 ? t('driver.earnings.pendingFinal', { count: data.summary.pendingFinalTrips }) : ''}</div>
            {data.summary.byCurrency.filter((c) => c.currency !== 'EUR').map((c) => <div key={c.currency} className="mt-1 text-sm">{money(c.recordedEarningsCents, c.currency)}</div>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[12px] border border-edge bg-elevated px-3 py-2" data-testid="pf-cash"><div className="text-[11px] text-muted">💶 {t('driver.statement.cash')}</div><div className="text-lg font-semibold tabular-nums">{money(eur?.cashCents ?? 0)}</div></div>
            <div className="rounded-[12px] border border-edge bg-elevated px-3 py-2" data-testid="pf-card"><div className="text-[11px] text-muted">💳 {t('driver.statement.card')}</div><div className="text-lg font-semibold tabular-nums">{money(eur?.cardCents ?? 0)}</div>{(eur?.cardToFleetCents ?? 0) > 0 && <div className="text-[11px] text-muted">{t('driver.statement.cardToFleet')}: {money(eur?.cardToFleetCents ?? 0)}</div>}</div>
          </div>
          {/* «Комиссия IL-Y» (2026-11-30, operator: the line stays, 0 % for now). */}
          <div className="flex justify-between rounded-[12px] border border-edge px-3 py-2 text-sm" data-testid="pf-commission"><span className="text-muted">{t('driver.books.commission', { pct: commissionPct })}</span><span className="font-semibold tabular-nums">{money(Math.round((totalEur * commissionPct) / 100))}</span></div>
          <div className="card p-4">
            <div className="mb-2 font-medium">{t('driver.statement.byDay')}</div>
            {days.length === 0 ? <p className="text-sm text-muted">{t('driver.statement.noTrips')}</p> : (
              <div className="max-h-[50dvh] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-[11px] text-muted"><th className="py-1 text-start font-medium">{t('driver.statement.day')}</th><th className="py-1 text-end font-medium">{t('driver.statement.trips')}</th><th className="py-1 text-end font-medium">{t('driver.statement.amount')}</th></tr></thead>
                  <tbody>{days.map((d) => <tr key={d.day + d.currency} className="border-t border-edge"><td className="py-1">{fmtDay(d.day)}</td><td className="py-1 text-end tabular-nums">{d.completedTrips}</td><td className="py-1 text-end tabular-nums">{money(d.recordedEarningsCents, d.currency)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </div>
          <button type="button" className="btn-primary block w-full text-center" onClick={() => void downloadCsv()} data-testid="pf-csv">⬇ {t('driver.books.csv')}</button>
          <button type="button" className="btn-secondary block w-full text-center" onClick={() => setStatement(true)} data-testid="pf-statement">📄 {t('driver.statement.open')}</button>
        </>
      )}
    </div>
  );
}
