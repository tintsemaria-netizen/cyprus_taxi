'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

// Support tickets for the passenger and the driver (2026-11-30, operator mockups t01–t04, s04).
// The same pieces on both sides: `base` = '/passenger/tickets' or '/driver/tickets', `href` builds a page link.

export type Viewer = 'PASSENGER' | 'DRIVER';
export type Kind = 'LOST_ITEM' | 'FOUND_ITEM' | 'PRICE' | 'COMPLAINT_DRIVER' | 'COMPLAINT_PASSENGER' | 'OTHER';
const ICON: Record<Kind, string> = { LOST_ITEM: '🎒', FOUND_ITEM: '🎒', PRICE: '💶', COMPLAINT_DRIVER: '😠', COMPLAINT_PASSENGER: '🙅', OTHER: '✉️' };
const pill = (s: string) => s === 'NEW' ? 'border-accent/60 text-accent' : s === 'IN_PROGRESS' ? 'border-warn/60 text-warn' : 'border-ok/50 text-ok';

interface Row { id: string; number: number; kind: Kind; status: string; at: string; itemWhat: string | null; last: { author: string; body: string } | null; unread: number }

export function TicketList({ base, href }: { base: string; href: (id: string) => string }) {
  const { t, locale } = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(() => { api<{ items: Row[] }>(base).then((r) => setRows(r.items)).catch(() => setRows([])); }, [base]);
  useEffect(load, [load]);
  useRefreshOnReturn(load);
  if (!rows) return <p className="py-3 text-sm text-muted">…</p>;
  if (!rows.length) return <p className="py-3 text-sm text-muted" data-testid="tickets-none">{t('support.none')}</p>;
  return (
    <div className="divide-y divide-edge" data-testid="tickets-list">
      {rows.map((r) => (
        <a key={r.id} href={href(r.id)} className="flex items-start gap-3 py-3" data-testid="ticket-row">
          <span className="mt-0.5 text-lg" aria-hidden>{ICON[r.kind]}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <b className="truncate">{t(`support.kind.${r.kind}` as MsgKey)}{r.itemWhat ? ` · ${r.itemWhat}` : ''}</b>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${pill(r.status)}`}>{t(`support.status.${r.status}` as MsgKey)}</span>
            </span>
            {r.last && <span className="mt-0.5 block truncate text-sm text-muted">{r.last.body.startsWith('escalated:') ? t('support.thread.escalated') : r.last.body}</span>}
            <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
              №{r.number} · {new Date(r.at).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              {r.unread > 0 && <span className="rounded-full bg-danger px-1.5 font-semibold text-white">{r.unread} {t('support.unread')}</span>}
            </span>
          </span>
          <span className="mt-1 text-muted rtl:-scale-x-100" aria-hidden>›</span>
        </a>
      ))}
    </div>
  );
}

/** The kinds a person can report about one trip (ride detail / driver trip detail). */
export function ProblemLinks({ viewer, bookingId, href }: { viewer: Viewer; bookingId: string; href: (kind: Kind) => string }) {
  const { t } = useT();
  const items: [Kind, MsgKey][] = viewer === 'PASSENGER'
    ? [['LOST_ITEM', 'support.pLost'], ['PRICE', 'support.pPrice'], ['COMPLAINT_DRIVER', 'support.pDriver'], ['OTHER', 'support.pOther']]
    : [['FOUND_ITEM', 'support.dFound'], ['COMPLAINT_PASSENGER', 'support.dPassenger'], ['OTHER', 'support.dOther']];
  return (
    <div className="card mt-3 px-4 py-1" data-testid="problem-links">
      <div className="pt-3 text-xs font-semibold uppercase tracking-wide text-muted">{t('support.problem')}</div>
      <div className="divide-y divide-edge">
        {items.map(([k, label]) => (
          <a key={k} href={href(k)} className="flex items-center gap-3 py-3 text-sm" data-testid={`problem-${k}`} data-booking={bookingId}>
            <span aria-hidden>{ICON[k]}</span><span className="flex-1">{t(label)}</span><span className="text-muted rtl:-scale-x-100" aria-hidden>›</span>
          </a>
        ))}
      </div>
    </div>
  );
}

/** Shrink a photo to a small JPEG (longest side 1024 px) so it fits the ticket. */
async function smallPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } finally { URL.revokeObjectURL(url); }
}

export function TicketForm({ base, viewer, kind, bookingId, botTopic, done }: { base: string; viewer: Viewer; kind: Kind; bookingId: string | null; botTopic?: string | null; done: (id: string) => void }) {
  const { t, locale } = useT();
  const item = kind === 'LOST_ITEM' || kind === 'FOUND_ITEM';
  const [what, setWhat] = useState('');
  const [where, setWhere] = useState<'front' | 'back' | 'trunk' | null>(null);
  const [contact, setContact] = useState('');
  const [pickWhere, setPickWhere] = useState('');
  const [pickWhen, setPickWhen] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ok = item ? what.trim().length > 0 : text.trim().length > 0;
  async function send() {
    setBusy(true); setErr(null);
    try {
      const body = item
        ? { kind, bookingId, lang: locale, itemWhat: what, itemWhere: where ? t(`support.form.${where}`) : null,
            itemPickup: kind === 'FOUND_ITEM' ? [pickWhere.trim(), pickWhen.trim()].filter(Boolean).join(' · ') || null : null,
            itemPhoto: photo, text: kind === 'LOST_ITEM' ? [what.trim(), where ? t(`support.form.${where}`) : '', contact.trim()].filter(Boolean).join(' · ') : '' }
        : { kind, bookingId, lang: locale, text, botTopic: botTopic ?? null };
      const r = await api<{ id: string }>(base, { method: 'POST', body });
      done(r.id);
    } catch (e) {
      setErr(e instanceof ApiRequestError && e.body.code === 'TOO_LATE' ? t('support.form.tooLate') : t('support.form.failed'));
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-3" data-testid="ticket-form">
      {item ? (
        <>
          <label className="block"><span className="label">{t('support.form.what')}</span>
            <input className="field mt-1" value={what} maxLength={120} onChange={(e) => setWhat(e.target.value)} data-testid="tf-what" autoFocus /></label>
          {kind === 'LOST_ITEM' && (
            <div><span className="label">{t('support.form.whereIn')}</span>
              <div className="mt-1 flex flex-wrap gap-2">
                {(['front', 'back', 'trunk'] as const).map((w) => (
                  <button key={w} type="button" onClick={() => setWhere(where === w ? null : w)} data-testid={`tf-where-${w}`}
                    className={`rounded-full border px-3 py-1.5 text-sm ${where === w ? 'border-accent bg-accent/10 text-accent' : 'border-edge'}`}>{t(`support.form.${w}`)}</button>
                ))}
              </div></div>
          )}
          {kind === 'LOST_ITEM' && <label className="block"><span className="label">{t('support.form.contact')}</span>
            <input className="field mt-1" value={contact} maxLength={120} onChange={(e) => setContact(e.target.value)} /></label>}
          {kind === 'FOUND_ITEM' && (
            <>
              <label className="block cursor-pointer rounded-[12px] border border-dashed border-edge p-3 text-center text-sm text-muted">
                {photo ? <img src={photo} alt="" className="mx-auto max-h-40 rounded-[10px]" /> : '📷'} <span className="mt-1 block">{t(photo ? 'support.form.photoChange' : 'support.form.photo')}</span>
                <input type="file" accept="image/*" className="hidden" data-testid="tf-photo" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await smallPhoto(f).catch(() => null)); }} />
              </label>
              <label className="block"><span className="label">{t('support.form.pickupWhere')}</span>
                <input className="field mt-1" value={pickWhere} maxLength={120} onChange={(e) => setPickWhere(e.target.value)} data-testid="tf-pick-where" /></label>
              <label className="block"><span className="label">{t('support.form.pickupWhen')}</span>
                <input className="field mt-1" value={pickWhen} maxLength={80} onChange={(e) => setPickWhen(e.target.value)} data-testid="tf-pick-when" /></label>
            </>
          )}
          <p className="text-xs text-muted">{t('support.form.window')}</p>
        </>
      ) : (
        <label className="block"><span className="label">{t('support.form.text')}</span>
          <textarea className="field mt-1 min-h-28" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} data-testid="tf-text" autoFocus /></label>
      )}
      {err && <p className="text-sm text-danger" data-testid="tf-error">{err}</p>}
      <button type="button" className="btn-primary w-full" disabled={!ok || busy} onClick={() => void send()} data-testid="tf-send">
        {t(kind === 'LOST_ITEM' ? 'support.form.sendDriver' : kind === 'FOUND_ITEM' ? 'support.form.tellPassenger' : 'support.form.send')}
      </button>
    </div>
  );
}

interface Thread {
  id: string; number: number; kind: Kind; status: string; mine: boolean; needsStaff: boolean; createdAt: string; callAfter: string | null; call: string | null;
  item: { what: string | null; where: string | null; pickup: string | null; photo: string | null } | null;
  trip: { reference: string; from: string; to: string; at: string } | null;
  messages: { id: string; author: string; body: string; translated: string | null; at: string }[];
}

export function TicketThread({ base, viewer, id }: { base: string; viewer: Viewer; id: string }) {
  const { t, locale } = useT();
  const [th, setTh] = useState<Thread | null>(null);
  const [missing, setMissing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const end = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    api<Thread>(`${base}/${id}?lang=${locale}`).then(setTh).catch((e) => { if (e instanceof ApiRequestError && e.status === 404) setMissing(true); });
  }, [base, id, locale]);
  useEffect(() => { load(); const h = window.setInterval(() => { load(); setNow(Date.now()); }, 15_000); return () => window.clearInterval(h); }, [load]);
  useRefreshOnReturn(load);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [th?.messages.length]);
  if (missing) return <p className="text-muted">—</p>;
  if (!th) return <p className="text-muted">…</p>;
  const item = th.kind === 'LOST_ITEM' || th.kind === 'FOUND_ITEM';
  const other = viewer === 'PASSENGER' ? 'DRIVER' : 'PASSENGER';
  const answered = th.messages.some((m) => m.author === other);
  const callIn = th.callAfter ? Math.max(0, Math.ceil((new Date(th.callAfter).getTime() - now) / 60_000)) : 0;
  const who = (a: string) => a === viewer ? t('support.thread.you') : a === 'DRIVER' ? t('support.thread.driver') : a === 'PASSENGER' ? t('support.thread.passenger') : a === 'STAFF' ? t('support.thread.staff') : t('support.thread.bot');
  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try { await api(`${base}/${id}`, { method: 'POST', body: { body: text, lang: locale } }); setText(''); load(); } catch { /* kept in the field */ } finally { setBusy(false); }
  }
  async function toSupport() {
    setBusy(true);
    try { await api(`${base}/${id}/escalate`, { method: 'POST' }); load(); } finally { setBusy(false); }
  }
  return (
    <div className="flex flex-col gap-3" data-testid="ticket-thread">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold">{ICON[th.kind]} {th.item?.what || t(`support.kind.${th.kind}` as MsgKey)}</h1>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${pill(th.status)}`}>{t(`support.status.${th.status}` as MsgKey)}</span>
      </div>
      {th.trip && <div className="text-sm text-muted">{t('support.thread.trip')} {th.trip.reference} · {th.trip.from} → {th.trip.to} · {new Date(th.trip.at).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>}
      {th.item && (th.item.photo || th.item.pickup || th.item.where) && (
        <div className="card p-3 text-sm" data-testid="ticket-item">
          {th.item.photo && <img src={th.item.photo} alt="" className="mb-2 max-h-48 w-full rounded-[10px] object-cover" />}
          {th.item.where && <div>📍 {th.item.where}</div>}
          {th.item.pickup && <div><span className="text-muted">{t('support.thread.pickup')}:</span> <b>{th.item.pickup}</b></div>}
        </div>
      )}
      <div className="flex flex-col gap-2" data-testid="ticket-messages">
        {th.messages.map((m) => m.body.startsWith('escalated:') ? (
          <div key={m.id} className="rounded-[12px] border border-edge bg-elevated/60 px-3 py-2 text-center text-xs text-muted">{t('support.thread.escalated')}</div>
        ) : (
          <div key={m.id} className={`max-w-[85%] rounded-[14px] px-3 py-2 text-sm ${m.author === viewer ? 'self-end bg-accent/15' : m.author === 'STAFF' ? 'border border-accent/50 bg-elevated' : 'bg-elevated'}`}>
            <div className="text-[11px] font-semibold text-muted">{who(m.author)} · {new Date(m.at).toLocaleTimeString(INTL_TAG[locale], { hour: '2-digit', minute: '2-digit' })}</div>
            <div className="whitespace-pre-wrap break-words">{m.translated ?? m.body}</div>
            {m.translated && <div className="mt-0.5 text-[11px] text-muted">{t('support.thread.translated')} · {m.body}</div>}
          </div>
        ))}
        <div ref={end} />
      </div>
      {th.status === 'RESOLVED' && <p className="text-center text-xs text-muted">{t('support.thread.resolved')}</p>}
      {item && th.status !== 'RESOLVED' && !answered && (
        <div className="card p-3 text-sm" data-testid="ticket-wait">
          <div>⏳ {t('support.thread.waiting')}</div>
          {th.call
            ? <a href={`tel:${th.call}`} className="btn-primary mt-2 w-full" data-testid="ticket-call">📞 {t(viewer === 'PASSENGER' ? 'support.thread.callDriver' : 'support.thread.callPassenger')}</a>
            : callIn > 0 && <div className="mt-1 text-xs text-muted">📞 {t('support.thread.callIn', { min: callIn })}</div>}
        </div>
      )}
      {item && !th.needsStaff && (
        <button type="button" className="rounded-[12px] border border-edge px-4 py-2.5 text-sm" disabled={busy} onClick={() => void toSupport()} data-testid="ticket-escalate">{t('support.form.toSupport')}</button>
      )}
      <div className="sticky bottom-0 flex gap-2 bg-page py-2">
        <input className="field flex-1" value={text} maxLength={2000} placeholder={t('support.thread.write')} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} data-testid="ticket-input" />
        <button type="button" className="btn-primary shrink-0 px-4" disabled={busy || !text.trim()} onClick={() => void send()} data-testid="ticket-send">➤</button>
      </div>
    </div>
  );
}
