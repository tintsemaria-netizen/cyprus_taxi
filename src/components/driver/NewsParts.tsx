'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

// Announcements for the driver (2026-11-30, operator mockups s07/t05): the list under the bell, and the «important»
// one over the screen — never during a trip: then only a thin line at the top; after the drop-off it waits under the bell.
export interface NewsItem { id: string; title: string; body: string; translated: boolean; original: { title: string; body: string } | null; important: boolean; at: string; read: boolean }

export function useNews() {
  const { locale } = useT();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const load = useCallback(() => { api<{ items: NewsItem[] }>(`/driver/news?lang=${locale}`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [locale]);
  const read = useCallback(async (id: string) => {
    await api(`/driver/news/${id}`, { method: 'POST' }).catch(() => {});
    setItems((xs) => xs?.map((x) => (x.id === id ? { ...x, read: true } : x)) ?? null);
  }, []);
  return { items, load, read };
}

function NewsCard({ n, onRead, open }: { n: NewsItem; onRead: () => void; open: boolean }) {
  const { t, locale } = useT();
  const [orig, setOrig] = useState(false);
  return (
    <div className={`card p-4 ${!n.read ? 'border-accent/60' : ''}`} data-testid="news-item">
      <div className="flex items-start justify-between gap-2">
        <b>{!n.read && <span className="me-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" />}{orig && n.original ? n.original.title : n.title}</b>
        {n.important && <span className="shrink-0 rounded-full border border-warn/60 px-2 py-0.5 text-xs text-warn">{t('support.news.important')}</span>}
      </div>
      <div className="text-xs text-muted">{new Date(n.at).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' })} · IL-Y</div>
      {open && <p className="mt-2 whitespace-pre-wrap text-sm">{orig && n.original ? n.original.body : n.body}</p>}
      {open && n.translated && <button type="button" className="mt-1 text-xs text-muted underline" onClick={() => setOrig(!orig)}>{orig ? t('support.news.translated') : t('support.news.original')}</button>}
      {open && (n.read ? <div className="mt-2 text-xs text-muted">✓ {t('support.news.readDone')}</div>
        : <button type="button" className="btn-primary mt-3 w-full" onClick={onRead} data-testid="news-read">{t('support.news.read')}</button>)}
    </div>
  );
}

export function NewsList({ openId }: { openId: string | null }) {
  const { t } = useT();
  const { items, load, read } = useNews();
  const [open, setOpen] = useState<string | null>(openId);
  useEffect(load, [load]);
  useRefreshOnReturn(load);
  if (!items) return <p className="text-muted">…</p>;
  if (!items.length) return <p className="text-muted">{t('support.news.none')}</p>;
  return (
    <div className="space-y-2" data-testid="news-list">
      {items.map((n) => (
        <div key={n.id} onClick={() => setOpen(n.id)}><NewsCard n={n} open={open === n.id || items.length === 1} onRead={() => void read(n.id)} /></div>
      ))}
    </div>
  );
}

/** The «important» one: over the screen when not driving; a thin line at the top during a trip. */
export function NewsImportant({ id, onTrip, onDone }: { id: string; onTrip: boolean; onDone: () => void }) {
  const { items, load, read } = useNews();
  useEffect(load, [load, id]);
  const n = items?.find((x) => x.id === id && !x.read);
  if (!n) return null;
  if (onTrip) return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+3.5rem)] z-40 border-b border-accent bg-[#1d2a10]/95 px-4 py-2 text-sm" data-testid="news-line">
      📢 <b>{n.title}</b>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" data-testid="news-important">
      <div className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <NewsCard n={n} open onRead={() => { void read(n.id).then(onDone); }} />
      </div>
    </div>
  );
}
