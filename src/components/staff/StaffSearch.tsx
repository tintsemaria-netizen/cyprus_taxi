'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { BackArrow } from '@/components/BackArrow';
import { StatusBadge } from '@/components/staff/StatusBadge';
import type { SearchHit, SearchResult } from '@/server/staff-search';
import type { SearchTool } from '@/components/staff/searchTools';
import { latinVariants } from '@/lib/translit';

const FIND_KEY = 'ily-search-find';
/** After a tool is opened from the search: find its text on the new page, scroll to it and light it up. */
export function useSearchSpotlight(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    let text: string | null = null;
    try { text = sessionStorage.getItem(FIND_KEY); sessionStorage.removeItem(FIND_KEY); } catch { /* private mode */ }
    if (!text) return;
    const want = text.trim().toLowerCase();
    let tries = 0;
    const look = () => {
      const main = document.querySelector('main') ?? document.body;
      let el: HTMLElement | null = null;
      const input = [...main.querySelectorAll<HTMLInputElement>('input[placeholder], textarea[placeholder]')].find((i) => i.placeholder.trim().toLowerCase().startsWith(want));
      if (input) el = input;
      if (!el) {
        const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const v = (n.textContent ?? '').trim().toLowerCase();
          if (v && (v === want || v.startsWith(want))) { el = n.parentElement; break; }
        }
      }
      if (!el) { if (++tries < 25) window.setTimeout(look, 200); return; }
      let box = (el.closest('button, select, input, textarea') as HTMLElement | null) ?? el;
      // A field name: light up the whole row (name + field), not just the words.
      const row = box.parentElement;
      if (!/^(BUTTON|SELECT|INPUT|TEXTAREA)$/.test(box.tagName) && row && row !== document.body && row.children.length <= 3 && row.querySelector('input, select, textarea')) box = row;
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      box.classList.add('ily-spot');
      window.setTimeout(() => box.classList.remove('ily-spot'), 4000);
    };
    window.setTimeout(look, 300);
  }, [ready]);
}

// Staff search «🔍» (2026-11-29, operator). A magnifier in the staff top bar (admin, dispatcher; not the fleet owner)
// opens one window: type anything — order number, address, name, phone digits, plate, territory, menu page —
// and the results come grouped; a tap opens the card. Ctrl+K / «/» open it on a computer.
// The window fits the screen (header and field stay, results scroll), closes on Escape, a backdrop tap and ‹.

export interface SearchPage { href: string; label: string; group?: string }
const RECENT_KEY = 'ily-staff-search-recent';
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 5); } catch { return []; } };
const saveRecent = (q: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((x) => x !== q)].slice(0, 5))); } catch { /* private mode */ } };

const ICON: Record<SearchHit['kind'] | 'page', string> = {
  booking: '🧾', driver: '👤', passenger: '🙋', vehicle: '🚗', fleet: '🏢', application: '📝', zone: '📍', page: '☰', ticket: '✉️', news: '📢', staff: '🧑‍💼',
};

export function StaffSearchButton({ pages, tools }: { pages: SearchPage[]; tools: SearchTool[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]');
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('staff.search.open')} title={`${t('staff.search.open')} (Ctrl+K)`} data-testid="staff-search-btn"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink hover:bg-elevated">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
      </button>
      {/* In a portal on <body> (2026-11-30): inside the blurred top bar a «fixed» window was cut to the bar on a
          computer screen and the page behind was not darkened. */}
      {open && createPortal(<SearchWindow pages={pages} tools={tools} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function SearchWindow({ pages, tools, onClose }: { pages: SearchPage[]; tools: SearchTool[]; onClose: () => void }) {
  const { t, locale } = useT();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [tab, setTab] = useState<string | null>(null);
  const moreBusy = useRef(false);
  useEffect(() => { setTab(null); }, [q]); // a new search opens on its first kind again
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setRecent(readRecent()); input.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || term.startsWith('>')) { setRes(term.startsWith('>') ? { q: term, groups: [] } : null); setBusy(false); return; }
    setBusy(true);
    let live = true;
    const h = window.setTimeout(() => {
      api<SearchResult>(`/staff/search?q=${encodeURIComponent(term)}`)
        .then((r) => { if (live) setRes(r); })
        .catch(() => { if (live) setRes({ q: term, groups: [] }); })
        .finally(() => { if (live) setBusy(false); });
    }, 250);
    return () => { live = false; window.clearTimeout(h); };
  }, [q]);

  const onlyTools = q.trim().startsWith('>');
  const term = q.trim().replace(/^>\s*/, '').toLowerCase();
  const typed = onlyTools || term.length >= 2;
  // Every word typed must be found (in any spelling) in the name or the everyday words of the tool / page.
  const words = term.split(/\s+/).filter(Boolean).map((w) => latinVariants(w));
  // A typed word must be the START of a word of the name (2026-11-29): «стоян» finds «Стоянки», not «раССТОЯНие».
  const fits = (hay: string) => {
    const hw = latinVariants(hay.toLowerCase()).join(' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.every((vs) => vs.some((v) => hw.some((w) => w.startsWith(v))));
  };
  const pageName = (href: string) => pages.find((p) => href === p.href)?.label ?? null;
  const toolHits = typed ? tools.filter((x) => !words.length || fits(`${t(x.label)} ${x.words}`)).slice(0, onlyTools ? 30 : 6) : [];
  const pageHits = term.length >= 2 && !onlyTools ? pages.filter((p) => fits(`${p.label} ${p.group ?? ''}`)).slice(0, 6) : [];
  const total = (res?.groups.reduce((a, g) => a + g.hits.length, 0) ?? 0) + pageHits.length + toolHits.length;
  const go = (href: string, find?: string) => {
    if (q.trim()) saveRecent(q.trim());
    if (find) { try { sessionStorage.setItem(FIND_KEY, find); } catch { /* private mode */ } }
    window.location.href = href;
  };
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' });
  const status = (h: SearchHit) => {
    if (!h.status) return null;
    if (h.kind === 'booking' || h.kind === 'application') return <StatusBadge status={h.status} />;
    const cls = h.status === 'ON_DUTY' ? 'text-accent border-accent/40' : h.status === 'INACTIVE' ? 'text-danger border-danger/40' : 'text-muted border-edge';
    return <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{t(`staff.search.st.${h.status}` as MsgKey)}</span>;
  };
  const row = (key: string, icon: string, title: string, sub: string | null, right: React.ReactNode, href: string | null, testid?: string, find?: string) => {
    const body = (
      <>
        <span className="mt-0.5 w-6 shrink-0 text-center text-base" aria-hidden>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">{title}</span>
            {right && <span className="shrink-0">{right}</span>}
          </span>
          {sub && <span className="mt-0.5 block truncate text-xs text-muted">{sub}</span>}
        </span>
        {href && <span className="mt-0.5 shrink-0 text-muted rtl:-scale-x-100" aria-hidden>›</span>}
      </>
    );
    return href
      ? <button key={key} type="button" onClick={() => go(href, find)} data-testid={testid} className="flex w-full items-start gap-3 px-3 py-2.5 text-start hover:bg-white/5">{body}</button>
      : <div key={key} data-testid={testid} className="flex w-full items-start gap-3 px-3 py-2.5">{body}</div>;
  };

  // Results by kind as tabs (2026-11-29, operator): a row of buttons «Заказы 6 · Водители 3 · Клиенты 1 …» under the
  // field, one kind shown at a time, so nothing has to be scrolled past. People come first, then orders.
  const ORDER: (SearchHit['kind'] | 'tool' | 'page')[] = ['tool', 'driver', 'passenger', 'booking', 'vehicle', 'fleet', 'application', 'ticket', 'news', 'staff', 'zone', 'page'];
  const sections = ORDER.flatMap((k): { key: string; label: string; n: number; more?: boolean; rows: React.ReactNode[] }[] => {
    if (k === 'tool') return toolHits.length ? [{ key: k, label: t('staff.search.tools'), n: toolHits.length,
      rows: toolHits.map((x) => row(`t-${x.label}`, '🛠', t(x.label), x.note ? t(x.note) : pageName(x.href), null, x.href, 'search-hit-tool', x.note ? undefined : t(x.find ?? x.label))) }] : [];
    if (k === 'page') return pageHits.length ? [{ key: k, label: t('staff.search.g.page'), n: pageHits.length,
      rows: pageHits.map((p) => row(`p-${p.href}`, ICON.page, p.label, p.group ?? null, null, p.href, 'search-hit-page')) }] : [];
    const g = res?.groups.find((x) => x.kind === k);
    return g ? [{ key: k, label: t(`staff.search.g.${k}` as MsgKey), n: g.hits.length, more: g.more,
      rows: g.hits.map((h) => row(`${k}-${h.id}`, ICON[h.kind], h.title,
        [h.kind === 'zone' && h.sub ? t(`staff.search.zone.${h.sub}` as MsgKey) : h.kind === 'ticket' && h.sub ? `${t(`staff.tickets.kind.${h.sub.split(' · ')[0]}` as MsgKey)} · ${t(`staff.tickets.by.${h.sub.split(' · ')[1]}` as MsgKey)}` : h.kind === 'staff' && h.sub ? h.sub.replace(/ · (\w+)$/, (_m, r: string) => ` · ${t(`staff.role.${r}` as MsgKey)}`) : h.sub, h.at ? when(h.at) : null].filter(Boolean).join(' · ') || null,
        status(h), h.href, `search-hit-${h.kind}`)) }] : [];
  });
  const cur = sections.find((x) => x.key === tab) ?? sections[0];
  // Scrolled to the end of a kind that has more → load its next part (2026-11-29, operator: «листать и смотреть все»).
  const loadMore = () => {
    const g = res?.groups.find((x) => x.kind === cur?.key);
    if (!g || !g.more || moreBusy.current) return;
    moreBusy.current = true;
    const term = q.trim();
    api<SearchResult>(`/staff/search?q=${encodeURIComponent(term)}&kind=${g.kind}&offset=${g.hits.length}`)
      .then((r) => {
        const add = r.groups.find((x) => x.kind === g.kind);
        setRes((old) => (!old || old.q !== term ? old : { ...old, groups: old.groups.map((x) => (x.kind === g.kind ? { ...x, hits: [...x.hits, ...(add?.hits ?? [])], more: !!add?.more } : x)) }));
      })
      .catch(() => {})
      .finally(() => { moreBusy.current = false; });
  };


  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 sm:p-4 sm:pt-[8vh]" onClick={onClose} data-testid="staff-search">
      <div className="flex h-[100dvh] w-full flex-col bg-page sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-xl sm:rounded-2xl sm:border sm:border-edge sm:bg-surface sm:shadow-2xl"
        onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('staff.search.open')}>
        <div className="flex items-center gap-1 border-b border-edge px-2 py-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
          <BackArrow onBack={onClose} />
          <div className="relative min-w-0 flex-1">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" type="text" autoComplete="off"
              placeholder={t('staff.search.placeholder')} data-testid="staff-search-input"
              className="field !ps-10 !pe-9" />
            {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="✕" className="absolute end-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-white/5">✕</button>}
          </div>
        </div>
        {typed && sections.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-b border-edge px-3 py-2 [scrollbar-width:none]" role="tablist" data-testid="search-tabs">
            {sections.map((x) => {
              const on = x.key === cur?.key;
              return (
                <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => setTab(x.key)} data-testid={`search-tab-${x.key}`}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium ${on ? 'border-accent bg-accent/10 text-accent' : 'border-edge text-ink hover:border-muted'}`}>
                  {x.label} <span className={on ? 'text-accent' : 'text-muted'}>{x.n}{x.more ? '+' : ''}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]"
          onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 200) loadMore(); }}>
          {!typed ? (
            <div className="p-3">
              {recent.length > 0 && (
                <>
                  <div className="px-1 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.search.recent')}</div>
                  <div className="flex flex-wrap gap-1.5" data-testid="staff-search-recent">
                    {recent.map((r) => <button key={r} type="button" onClick={() => setQ(r)} className="rounded-full border border-edge px-3 py-1 text-sm hover:border-accent">{r}</button>)}
                  </div>
                </>
              )}
              <div className="mt-3 rounded-[12px] border border-edge bg-elevated/50 p-3 text-sm text-muted">{t('staff.search.hint')}{tools.length > 0 && <> {t('staff.search.toolsOnly')}</>}</div>
            </div>
          ) : (
            <>
              {cur && <div className="divide-y divide-edge" data-testid={`search-tab-body-${cur.key}`}>{cur.rows}</div>}
              {cur?.more && <button type="button" onClick={loadMore} className="w-full py-3 text-center text-sm text-muted" data-testid="search-more">{t('staff.search.more')}</button>}
              {!busy && res && total === 0 && <div className="p-6 text-center text-sm text-muted" data-testid="staff-search-empty">{t('staff.search.none', { q: q.trim() })}</div>}
              {busy && !res && toolHits.length + pageHits.length === 0 && <div className="p-6 text-center text-sm text-muted">{t('staff.loading')}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
