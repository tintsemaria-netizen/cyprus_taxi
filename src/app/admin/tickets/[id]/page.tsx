'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { BackArrow } from '@/components/BackArrow';
import { api } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';

export const dynamic = 'force-dynamic';

// One ticket for the staff (2026-11-30, operator mockup s03): links to the order, the passenger and the driver, status and
// who handles it, the thread with replies and internal notes (only the staff see them).
interface T {
  id: string; number: number; kind: string; status: string; openedBy: string; needsStaff: boolean; botTopic: string | null; createdAt: string; assigneeId: string | null;
  passenger: { id: string; name: string } | null; driver: { id: string; name: string } | null;
  trip: { id: string; reference: string; from: string; to: string; fareCents: number | null } | null;
  item: { what: string | null; where: string | null; pickup: string | null; photo: string | null } | null;
  team: { id: string; displayName: string }[];
  messages: { id: string; author: string; staff: string | null; body: string; internal: boolean; at: string }[];
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <StaffShell roles={['ADMIN']}>{() => <Ticket id={id} />}</StaffShell>;
}

function Ticket({ id }: { id: string }) {
  const { t, locale } = useT();
  const [d, setD] = useState<T | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api<T>(`/admin/tickets/${id}`).then(setD).catch(() => {}); }, [id]);
  useEffect(() => { load(); const h = window.setInterval(load, 20_000); return () => window.clearInterval(h); }, [load]);
  if (!d) return <div className="p-8 text-muted">{t('staff.loading')}</div>;
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' });
  async function patch(body: object) { setBusy(true); try { await api(`/admin/tickets/${id}`, { method: 'PATCH', body }); load(); } finally { setBusy(false); } }
  async function send(internal: boolean) {
    if (!text.trim()) return;
    setBusy(true);
    try { await api(`/admin/tickets/${id}`, { method: 'POST', body: { body: text, internal } }); setText(''); load(); } finally { setBusy(false); }
  }
  const row = (label: string, value: React.ReactNode) => <div className="flex items-center justify-between gap-3 py-1.5 text-sm"><span className="text-muted">{label}</span><span className="min-w-0 text-end">{value}</span></div>;
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6" data-testid="tk-detail">
      <div className="flex items-center gap-1"><BackArrow className="-ms-2" fallback="/admin/tickets" /><h1 className="text-lg font-bold">{t(`staff.tickets.kind.${d.kind}` as MsgKey)} <span className="text-muted">№{d.number}</span></h1></div>
      <div className="card mt-3 divide-y divide-edge px-4 py-1">
        {d.trip && row(t('staff.tickets.trip'), <a className="text-accent" href={`/dispatch/bookings/${d.trip.id}`}>{d.trip.reference} · {d.trip.from} → {d.trip.to} ›</a>)}
        {d.passenger && row(t('staff.tickets.passenger'), <a className="text-accent" href={`/admin/passengers?q=${encodeURIComponent(d.passenger.name)}`}>{d.passenger.name} ›</a>)}
        {d.driver && row(t('staff.tickets.driver'), <a className="text-accent" href={`/admin/drivers/${d.driver.id}`}>{d.driver.name} ›</a>)}
        {d.trip?.fareCents != null && row(t('staff.tickets.fare'), `${(d.trip.fareCents / 100).toFixed(2)} €`)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block"><span className="label">{t('staff.tickets.status')}</span>
          <select className="field mt-1" value={d.status} disabled={busy} onChange={(e) => void patch({ status: e.target.value })} data-testid="tk-status">
            {['NEW', 'IN_PROGRESS', 'RESOLVED'].map((s) => <option key={s} value={s}>{t(`staff.tickets.st.${s}` as MsgKey)}</option>)}
          </select></label>
        <label className="block"><span className="label">{t('staff.tickets.assignee')}</span>
          <select className="field mt-1" value={d.assigneeId ?? ''} disabled={busy} onChange={(e) => void patch({ assigneeId: e.target.value || null })} data-testid="tk-assignee">
            <option value="">{t('staff.tickets.nobody')}</option>
            {d.team.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
          </select></label>
      </div>
      {d.botTopic && <p className="mt-3 rounded-[12px] border border-edge bg-elevated/60 px-3 py-2 text-sm text-muted">🤖 {t('staff.tickets.bot', { topic: t(`support.bot.${d.botTopic}` as MsgKey) })}</p>}
      {d.item && (
        <div className="card mt-3 p-3 text-sm">
          {d.item.photo && <img src={d.item.photo} alt="" className="mb-2 max-h-56 w-full rounded-[10px] object-cover" />}
          <b>{d.item.what}</b>{d.item.where ? ` · ${d.item.where}` : ''}
          {d.item.pickup && <div className="mt-1"><span className="text-muted">{t('staff.tickets.pickup')}:</span> {d.item.pickup}</div>}
        </div>
      )}
      <h2 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.tickets.thread')}</h2>
      <div className="mt-2 flex flex-col gap-2" data-testid="tk-messages">
        {d.messages.map((m) => m.body.startsWith('escalated:') ? (
          <div key={m.id} className="rounded-[12px] border border-warn/50 px-3 py-2 text-center text-xs text-warn">⚑ {t('staff.tickets.escalated')} · {t(`staff.tickets.from.${m.body.slice(10)}` as MsgKey)} · {when(m.at)}</div>
        ) : (
          <div key={m.id} className={`max-w-[90%] rounded-[14px] px-3 py-2 text-sm ${m.internal ? 'self-end border border-dashed border-warn/60 bg-warn/5' : m.author === 'STAFF' ? 'self-end border border-accent/50 bg-accent/10' : 'bg-elevated'}`}>
            <div className="text-[11px] font-semibold text-muted">{m.internal ? t('staff.tickets.internal') : t(`staff.tickets.from.${m.author}` as MsgKey)}{m.staff ? ` · ${m.staff}` : ''} · {when(m.at)}</div>
            <div className="whitespace-pre-wrap break-words">{m.body}</div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <textarea className="field min-h-20" value={text} maxLength={2000} placeholder={t('staff.tickets.reply')} onChange={(e) => setText(e.target.value)} data-testid="tk-text" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" className="btn-primary" disabled={busy || !text.trim()} onClick={() => void send(false)} data-testid="tk-send">{t('staff.tickets.send')}</button>
          <button type="button" className="rounded-[12px] border border-warn/60 px-4 py-2.5 text-sm text-warn" disabled={busy || !text.trim()} onClick={() => void send(true)} data-testid="tk-note">🔒 {t('staff.tickets.note')}</button>
        </div>
      </div>
    </div>
  );
}
