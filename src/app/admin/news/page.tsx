'use client';

import { useCallback, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { api } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';

export const dynamic = 'force-dynamic';

// Announcements to drivers (2026-11-30, operator mockups s06/s07): to all, to a town or to a fleet; «will get: N»;
// each driver reads it in his language; «read N of M» and who did not.
type Aud = 'ALL' | 'CITY' | 'FLEET';
interface Sent { id: string; title: string; body: string; important: boolean; at: string; audience: Aud; city: string | null; fleet: string | null; total: number; read: number }

export default function Page() {
  return <StaffShell roles={['ADMIN']}>{() => <News />}</StaffShell>;
}

function News() {
  const { t, locale } = useT();
  const [aud, setAud] = useState<Aud>('ALL');
  const [city, setCity] = useState('LIMASSOL');
  const [fleetId, setFleetId] = useState('');
  const [fleets, setFleets] = useState<{ id: string; name: string }[]>([]);
  const [towns, setTowns] = useState<string[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [important, setImportant] = useState(false);
  const [sent, setSent] = useState<Sent[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState<Record<string, { id: string; name: string }[]>>({});
  const load = useCallback(() => { api<{ items: Sent[]; towns: string[] }>('/admin/news').then((r) => { setSent(r.items); setTowns(r.towns); }).catch(() => {}); }, []);
  useEffect(() => { load(); api<{ fleets?: { id: string; name: string }[]; items?: { id: string; name: string }[] }>('/admin/fleets').then((r) => setFleets(r.fleets ?? r.items ?? [])).catch(() => {}); }, [load]);
  const q = aud === 'CITY' ? `audience=CITY&city=${city}` : aud === 'FLEET' ? `audience=FLEET&fleetId=${fleetId}` : 'audience=ALL';
  useEffect(() => { setCount(null); if (aud === 'FLEET' && !fleetId) return; api<{ count: number }>(`/admin/news/count?${q}`).then((r) => setCount(r.count)).catch(() => {}); }, [q, aud, fleetId]);
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' });
  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ count: number }>('/admin/news', { method: 'POST', body: { audience: aud, city, fleetId, title, body, important, lang: locale } });
      setMsg(t('staff.news.sentOk', { n: r.count })); setTitle(''); setBody(''); setImportant(false); load();
    } catch { setMsg(t('staff.news.nobody')); } finally { setBusy(false); }
  }
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent/10 text-accent' : 'border-edge'}`;
  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <h1 className="text-xl font-bold">{t('staff.news.title')}</h1>
      <section className="card mt-3 p-4" data-testid="news-form">
        <div className="label">{t('staff.news.to')}</div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {(['ALL', 'CITY', 'FLEET'] as Aud[]).map((a) => <button key={a} type="button" className={chip(aud === a)} onClick={() => setAud(a)} data-testid={`news-aud-${a}`}>{t(`staff.news.${a}` as MsgKey)}</button>)}
        </div>
        {aud === 'CITY' && (
          <>
            <div className="mt-2 flex flex-wrap gap-1.5">{towns.map((c) => <button key={c} type="button" className={chip(city === c)} onClick={() => setCity(c)} data-testid={`news-city-${c}`}>{t(`staff.news.town.${c}` as MsgKey)}</button>)}</div>
            <p className="mt-1 text-xs text-muted">{t('staff.news.townHint')}</p>
          </>
        )}
        {aud === 'FLEET' && (
          <select className="field mt-2" value={fleetId} onChange={(e) => setFleetId(e.target.value)} data-testid="news-fleet">
            <option value="">{t('staff.news.chooseFleet')}</option>
            {fleets.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        )}
        <p className="mt-2 text-sm" data-testid="news-count">{count != null ? <b>{t('staff.news.willGet', { n: count })}</b> : '…'}</p>
        <label className="mt-3 block"><span className="label">{t('staff.news.subject')}</span>
          <input className="field mt-1" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} data-testid="news-title" /></label>
        <label className="mt-2 block"><span className="label">{t('staff.news.text')}</span>
          <textarea className="field mt-1 min-h-24" value={body} maxLength={3000} onChange={(e) => setBody(e.target.value)} data-testid="news-body" /></label>
        <p className="mt-2 text-xs text-muted">🌐 {t('staff.news.translateNote')}</p>
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#C8FF46]" checked={important} onChange={(e) => setImportant(e.target.checked)} data-testid="news-important" /> {t('staff.news.important')}</label>
        {msg && <p className="mt-2 text-sm text-accent" data-testid="news-msg">{msg}</p>}
        <button type="button" className="btn-primary mt-3 w-full" disabled={busy || !title.trim() || !body.trim() || !count} onClick={() => void send()} data-testid="news-send">
          {t('staff.news.send', { n: count ?? 0 })}
        </button>
      </section>
      <h2 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.news.sent')}</h2>
      <div className="mt-2 space-y-2" data-testid="news-sent">
        {sent?.map((s) => (
          <div key={s.id} className="card p-3">
            <div className="flex items-center justify-between gap-2"><b className="truncate">{s.title}</b>{s.important && <span className="shrink-0 rounded-full border border-warn/60 px-2 py-0.5 text-xs text-warn">{t('staff.news.impTag')}</span>}</div>
            <div className="text-xs text-muted">{when(s.at)} · {s.audience === 'CITY' && s.city ? t(`staff.news.town.${s.city}` as MsgKey) : s.audience === 'FLEET' ? s.fleet : t('staff.news.ALL')}</div>
            <div className="mt-2 text-sm">{t('staff.news.readOf', { r: s.read, t: s.total })}</div>
            <div className="mt-1 h-1.5 rounded-full bg-elevated"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${s.total ? Math.round((s.read / s.total) * 100) : 0}%` }} /></div>
            {s.total > s.read && (
              <button type="button" className="mt-2 text-xs text-muted underline" onClick={() => api<{ unread: { id: string; name: string }[] }>(`/admin/news/${s.id}`).then((r) => setUnread((u) => ({ ...u, [s.id]: r.unread })))} data-testid="news-unread">
                {t('staff.news.unread', { n: s.total - s.read })} ›
              </button>
            )}
            {unread[s.id] && <div className="mt-1 flex flex-wrap gap-1">{unread[s.id].map((d) => <a key={d.id} href={`/admin/drivers/${d.id}`} className="rounded-full border border-edge px-2 py-0.5 text-xs">{d.name}</a>)}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
