'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';

// «Закрыть доступ» (2026-11-30, operator mockup s05): one panel for a driver's card and a client's card.
// 1 / 3 / 7 days, until a date or for good; the reason is required and shown to the person; the note is for the staff.
type Hist = { id: string; reason: string; note: string | null; createdAt: string; until: string | null; by: string; active: boolean; endedAt: string | null; endedBy: string | null };
type How = 1 | 3 | 7 | 'date' | 'ever';

export function AccessBlockPanel({ base }: { base: string }) {
  const { t, locale } = useT();
  const [hist, setHist] = useState<Hist[] | null>(null);
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState<How>(3);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<{ items: Hist[] }>(`${base}/blocks`).then((r) => setHist(r.items)).catch(() => setHist([])); }, [base]);
  useEffect(load, [load]);
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' });
  const active = hist?.find((h) => h.active) ?? null;
  const opensAt = typeof how === 'number' ? new Date(Date.now() + how * 86_400_000).toISOString() : how === 'date' && date ? new Date(`${date}T00:00:00`).toISOString() : null;

  async function save() {
    setBusy(true); setErr(null);
    try {
      await api(`${base}/blocks`, { method: 'POST', body: { reason, note: note || null, ...(typeof how === 'number' ? { days: how } : how === 'ever' ? { forever: true } : { until: opensAt }) } });
      setOpen(false); setReason(''); setNote(''); load();
    } catch (e) {
      const f = e instanceof ApiRequestError ? Object.keys(e.body.fieldErrors ?? {})[0] : null;
      setErr(t(f === 'until' ? 'staff.blocks.errUntil' : 'staff.blocks.errReason'));
    } finally { setBusy(false); }
  }
  async function lift(id: string) { setBusy(true); try { await api(`/admin/blocks/${id}`, { method: 'DELETE' }); load(); } finally { setBusy(false); } }

  return (
    <section className="mt-4" data-testid="block-panel">
      {active ? (
        <div className="card border-danger/60 p-4" data-testid="block-active">
          <div className="text-xs font-semibold uppercase tracking-wide text-danger">⏸ {t('staff.blocks.active')} · {active.until ? t('staff.blocks.until', { when: when(active.until) }) : t('staff.blocks.forever')}</div>
          <div className="mt-1 text-sm">«{active.reason}»</div>
          {active.note && <div className="mt-1 text-xs text-muted">🔒 {active.note}</div>}
          <div className="mt-1 text-xs text-muted">{t('staff.blocks.by', { who: active.by })} · {when(active.createdAt)}</div>
          <button type="button" className="btn-primary mt-3 w-full" disabled={busy} onClick={() => void lift(active.id)} data-testid="block-lift">{t('staff.blocks.lift')}</button>
        </div>
      ) : !open ? (
        <button type="button" className="w-full rounded-[12px] border border-danger/60 px-4 py-2.5 text-sm font-medium text-danger" onClick={() => setOpen(true)} data-testid="block-open">⏸ {t('staff.blocks.title')}</button>
      ) : (
        <div className="card border-danger/60 p-4" data-testid="block-form">
          <div className="text-xs font-semibold uppercase tracking-wide text-danger">{t('staff.blocks.title')}</div>
          <div className="mt-2 text-sm text-muted">{t('staff.blocks.how')}</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {([1, 3, 7, 'date', 'ever'] as How[]).map((h) => (
              <button key={String(h)} type="button" onClick={() => setHow(h)} data-testid={`block-how-${h}`}
                className={`rounded-full border px-3 py-1.5 text-sm ${how === h ? 'border-accent bg-accent/10 text-accent' : 'border-edge'}`}>
                {t(h === 1 ? 'staff.blocks.d1' : h === 3 ? 'staff.blocks.d3' : h === 7 ? 'staff.blocks.d7' : h === 'date' ? 'staff.blocks.date' : 'staff.blocks.ever')}
              </button>
            ))}
          </div>
          {how === 'date' && <input type="date" className="field mt-2" value={date} onChange={(e) => setDate(e.target.value)} data-testid="block-date" />}
          <label className="mt-3 block"><span className="label">{t('staff.blocks.reason')}</span>
            <input className="field mt-1" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} data-testid="block-reason" /></label>
          <label className="mt-2 block"><span className="label">{t('staff.blocks.note')}</span>
            <input className="field mt-1" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} data-testid="block-note" /></label>
          <p className="mt-2 text-sm">{opensAt ? t('staff.blocks.opensAt', { when: when(opensAt) }) : how === 'ever' ? t('staff.blocks.opensNever') : ''}</p>
          {base.includes('/drivers/') && <p className="mt-1 text-xs text-muted">{t('staff.blocks.tripNote')}</p>}
          {err && <p className="mt-2 text-sm text-danger">{err}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="rounded-[12px] border border-edge px-4 py-2.5 text-sm" onClick={() => setOpen(false)}>✕</button>
            <button type="button" className="rounded-[12px] bg-danger px-4 py-2.5 text-sm font-semibold text-white" disabled={busy || reason.trim().length < 3} onClick={() => void save()} data-testid="block-save">{t('staff.blocks.confirm')}</button>
          </div>
        </div>
      )}
      {hist && hist.filter((h) => !h.active).length > 0 && (
        <div className="mt-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.blocks.history')}</div>
          <div className="card mt-1 divide-y divide-edge px-3">
            {hist.filter((h) => !h.active).map((h) => (
              <div key={h.id} className="py-2 text-sm">
                <div>«{h.reason}» · {h.until ? t('staff.blocks.until', { when: when(h.until) }) : t('staff.blocks.forever')}</div>
                <div className="text-xs text-muted">{t('staff.blocks.by', { who: h.by })} · {when(h.createdAt)}{h.endedAt ? ` · ${h.endedBy ? t('staff.blocks.endedBy', { who: h.endedBy }) : t('staff.blocks.ended', { when: when(h.endedAt) })}` : ''}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
