'use client';

import { useCallback, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { TARIFF_KEYS, type TariffValues } from '@/lib/tariff-values';

export const dynamic = 'force-dynamic';

// Admin «Тарифы» (2026-11-29, operator). The published Cyprus meter is shown read-only; our own numbers are edited
// here. An admin sends them for approval; the superadmin approves / rejects, and his own change is active at once.
// The texts that tell these numbers read them from the server, so they change with the tariff.

type Key = keyof TariffValues;
interface Diff { key: Key; from: number; to: number }
interface Page {
  regulated: { day: { initialCents: number; perKmCents: number }; night: { initialCents: number; perKmCents: number }; waitingPerHourCents: { day: number; night: number }; luggagePieceCents: number; holidaySurchargeCents: number };
  active: { version: number; values: TariffValues };
  limits: Record<Key, [number, number]>;
  canDecide: boolean;
  pending: { id: string; version: number; note: string | null; proposedAt: string; proposedBy: string; values: TariffValues; diff: Diff[] } | null;
  history: { id: string; version: number; status: 'ACTIVE' | 'SUPERSEDED' | 'REJECTED'; note: string | null; proposedBy: string; decidedBy: string | null; at: string; diff: Diff[] }[];
}

const MONEY = new Set<Key>(['lateCancelFeeCents', 'prebookCancelFeeCents', 'shareNoShowFeeCents']);
const GROUPS: { title: MsgKey; keys: Key[] }[] = [
  { title: 'staff.tariffs.own', keys: ['markupPct', 'xlPct'] },
  { title: 'staff.tariffs.cancel', keys: ['lateCancelFeeCents', 'lateCancelAfterPaidMin', 'prebookCancelFeeCents', 'prebookCancelMin'] },
  { title: 'staff.tariffs.share', keys: ['shareDiscountPct', 'shareNoShowFeeCents'] },
  { title: 'staff.tariffs.misc', keys: ['commissionPct'] },
];

export default function Page() {
  return <StaffShell roles={['ADMIN']}>{() => <Tariffs />}</StaffShell>;
}

function Tariffs() {
  const { t, locale } = useT();
  const [p, setP] = useState<Page | null>(null);
  const [form, setForm] = useState<Record<Key, string> | null>(null);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const eur = (c: number, frac = 2, maxFrac = frac) => (c / 100).toLocaleString(INTL_TAG[locale], { minimumFractionDigits: frac, maximumFractionDigits: maxFrac }) + ' €';
  const show = (k: Key, v: number) => (MONEY.has(k) ? eur(v) : String(v));
  const toForm = (v: TariffValues) => Object.fromEntries(TARIFF_KEYS.map((k) => [k, MONEY.has(k) ? String(v[k] / 100) : String(v[k])])) as Record<Key, string>;
  const load = useCallback(() => api<Page>('/admin/tariffs').then((r) => { setP(r); setForm(toForm(r.active.values)); }).catch(() => {}), []);
  useEffect(() => { void load(); }, [load]);

  if (!p || !form) return <div className="p-8 text-muted">{t('staff.loading')}</div>;
  const values = Object.fromEntries(TARIFF_KEYS.map((k) => [k, MONEY.has(k) ? Math.round(Number(form[k].replace(',', '.')) * 100) : Number(form[k])])) as unknown as TariffValues;
  const changed = TARIFF_KEYS.filter((k) => values[k] !== p.active.values[k]);
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' });
  const k1 = 1 + values.markupPct / 100;
  const r = p.regulated;

  async function submit() {
    setBusy(true); setMsg(null);
    try {
      const res = await api<{ status: 'PROPOSED' | 'ACTIVE' }>('/admin/tariffs', { method: 'POST', body: { values, note: note.trim() || null } });
      setMsg({ ok: true, text: t(res.status === 'ACTIVE' ? 'staff.tariffs.saved' : 'staff.tariffs.sent') });
      setNote('');
      await load();
    } catch (e) {
      if (e instanceof ApiRequestError) {
        const f = Object.keys(e.body.fieldErrors ?? {})[0];
        setMsg({ ok: false, text: e.status === 409 ? t('staff.tariffs.pendingExists') : f && f !== '_' ? t('staff.tariffs.range', { f: t(`staff.tariffs.${f}` as MsgKey) }) : t('staff.tariffs.same') });
      }
    } finally { setBusy(false); }
  }
  async function decide(action: 'approve' | 'reject') {
    if (!p?.pending) return;
    setBusy(true); setMsg(null);
    try { await api(`/admin/tariffs/${p.pending.id}`, { method: 'POST', body: { action } }); await load(); }
    catch { /* shown by the reload */ } finally { setBusy(false); }
  }

  const diffRows = (d: Diff[]) => d.map((x) => (
    <div key={x.key} className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted">{t(`staff.tariffs.${x.key}` as MsgKey)}</span>
      <span className="shrink-0"><s className="text-muted">{show(x.key, x.from)}</s> → <b className="text-accent">{show(x.key, x.to)}</b></span>
    </div>
  ));

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold">
        {t('staff.tariffs.title')}
        <span className="rounded-full border border-ok/50 px-2 py-0.5 text-xs font-medium text-ok">{p.active.version ? t('staff.tariffs.version', { v: p.active.version }) : t('staff.tariffs.builtIn')}</span>
      </h1>
      <p className="mt-1 text-sm text-muted">{t('staff.tariffs.sub')}</p>

      {p.pending && (
        <section className="card mt-4 border-warn/60 p-4" data-testid="tariff-pending">
          <div className="text-xs font-semibold uppercase tracking-wide text-warn">{t('staff.tariffs.pendingTitle')}</div>
          <div className="mt-1 text-sm">{t('staff.tariffs.pendingBy', { who: p.pending.proposedBy, at: when(p.pending.proposedAt) })}</div>
          {p.pending.note && <div className="mt-1 text-sm text-muted">«{p.pending.note}»</div>}
          <div className="mt-2 divide-y divide-edge">{diffRows(p.pending.diff)}</div>
          <p className="mt-2 text-xs text-muted">{t('staff.tariffs.textsNote')} {t('staff.tariffs.oldOrders')}</p>
          {p.canDecide ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => void decide('approve')} data-testid="tariff-approve">{t('staff.tariffs.approve')}</button>
              <button type="button" className="rounded-[12px] border border-danger px-4 py-2.5 font-medium text-danger" disabled={busy} onClick={() => void decide('reject')} data-testid="tariff-reject">{t('staff.tariffs.reject')}</button>
            </div>
          ) : <div className="mt-3 text-sm text-warn">⏳ {t('staff.tariffs.waiting')}</div>}
        </section>
      )}

      <section className="card mt-4 p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.tariffs.regulated')}</div>
        <div className="mt-2 divide-y divide-edge text-sm">
          <div className="flex justify-between gap-3 py-1.5"><span>{t('staff.tariffs.day')}</span><span className="shrink-0 whitespace-nowrap">{eur(r.day.initialCents)} + {eur(r.day.perKmCents)}{t('staff.tariffs.perKm')}</span></div>
          <div className="flex justify-between gap-3 py-1.5"><span>{t('staff.tariffs.night')}</span><span className="shrink-0 whitespace-nowrap">{eur(r.night.initialCents)} + {eur(r.night.perKmCents)}{t('staff.tariffs.perKm')}</span></div>
          <div className="flex justify-between gap-3 py-1.5"><span>{t('staff.tariffs.wait')}</span><span className="shrink-0">{eur(r.waitingPerHourCents.day, 0)} / {eur(r.waitingPerHourCents.night, 0)}{t('staff.tariffs.perHour')}</span></div>
          <div className="flex justify-between gap-3 py-1.5"><span>{t('staff.tariffs.luggage')}</span><span>{eur(r.luggagePieceCents)}</span></div>
          <div className="flex justify-between gap-3 py-1.5"><span>{t('staff.tariffs.holiday')}</span><span>{eur(r.holidaySurchargeCents)}</span></div>
        </div>
        <p className="mt-2 text-xs text-muted">{t('staff.tariffs.regNote')}</p>
      </section>

      {GROUPS.map((g) => (
        <section key={g.title} className="card mt-3 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t(g.title)}</div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {g.keys.map((k) => {
              const [lo, hi] = p.limits[k];
              const on = changed.includes(k);
              return (
                <label key={k} className="block">
                  <span className="label">{t(`staff.tariffs.${k}` as MsgKey)}</span>
                  <input className={`field mt-1 ${on ? '!border-accent' : ''}`} inputMode="decimal" value={form[k]} data-testid={`tariff-${k}`}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    min={MONEY.has(k) ? lo / 100 : lo} max={MONEY.has(k) ? hi / 100 : hi} />
                </label>
              );
            })}
          </div>
          {g.keys.includes('markupPct') && (
            <p className="mt-2 text-xs text-muted">{t('staff.tariffs.markupNow', { day: eur(Math.round(r.day.initialCents * k1)), dkm: eur(r.day.perKmCents * k1, 2, 4), night: eur(Math.round(r.night.initialCents * k1)), nkm: eur(r.night.perKmCents * k1, 2, 4) })}</p>
          )}
          {g.keys.includes('commissionPct') && <p className="mt-2 text-xs text-muted">{t('staff.tariffs.commissionHint')}</p>}
        </section>
      ))}

      <section className="card mt-3 p-4">
        <label className="block"><span className="label">{t('staff.tariffs.note')}</span>
          <input className="field mt-1" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} data-testid="tariff-note" /></label>
        {changed.length > 0 && <p className="mt-2 text-xs text-muted">{t('staff.tariffs.textsNote')} {t('staff.tariffs.oldOrders')}</p>}
        {msg && <p className={`mt-3 rounded-[12px] border px-3 py-2 text-sm ${msg.ok ? 'border-accent/40 bg-accent/10' : 'border-danger/50 bg-danger/10 text-danger'}`} data-testid="tariff-msg">{msg.text}</p>}
        <button type="button" className="btn-primary mt-3 w-full" disabled={busy || changed.length === 0 || (!!p.pending && !p.canDecide)} onClick={() => void submit()} data-testid="tariff-submit">
          {t(p.canDecide ? 'staff.tariffs.saveOwner' : 'staff.tariffs.propose')}
        </button>
      </section>

      {p.history.length > 0 && (
        <section className="mt-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.tariffs.history')}</div>
          <div className="card mt-2 divide-y divide-edge px-4">
            {p.history.map((h) => (
              <div key={h.id} className="py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <b>v{h.version} · {when(h.at)}</b>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${h.status === 'ACTIVE' ? 'border-ok/50 text-ok' : h.status === 'REJECTED' ? 'border-danger/50 text-danger' : 'border-edge text-muted'}`}>{t(`staff.tariffs.st.${h.status}` as MsgKey)}</span>
                </div>
                <div className="text-xs text-muted">{h.proposedBy}{h.decidedBy && h.decidedBy !== h.proposedBy ? ` → ${h.decidedBy}` : ''}{h.note ? ` · «${h.note}»` : ''}</div>
                <div className="divide-y divide-edge">{diffRows(h.diff)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
