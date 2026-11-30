'use client';

import { useCallback, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { api } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

export const dynamic = 'force-dynamic';

// «Обращения» (2026-11-30, operator mockup s03): new / in progress / resolved / mine, and the lost / found items the
// passenger and the driver are sorting out themselves (for a look).
type F = 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'MINE' | 'ITEMS';
interface Item { id: string; number: number; kind: string; status: string; openedBy: string; at: string; first: string; reference: string | null; passenger: string | null; driver: string | null; assignee: string | null }

export default function Page() {
  return <StaffShell roles={['ADMIN']}>{() => <Tickets />}</StaffShell>;
}

function Tickets() {
  const { t, locale } = useT();
  const [f, setF] = useState<F>('NEW');
  const [d, setD] = useState<{ counts: Record<string, number>; items: Item[] } | null>(null);
  const load = useCallback(() => { api<{ counts: Record<string, number>; items: Item[] }>(`/admin/tickets?filter=${f}`).then(setD).catch(() => {}); }, [f]);
  useEffect(() => { load(); const h = window.setInterval(load, 20_000); return () => window.clearInterval(h); }, [load]);
  useRefreshOnReturn(load);
  const pill = (s: string) => s === 'NEW' ? 'border-accent/60 text-accent' : s === 'IN_PROGRESS' ? 'border-warn/60 text-warn' : 'border-ok/50 text-ok';
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <h1 className="text-xl font-bold">{t('staff.tickets.title')}</h1>
      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist">
        {(['NEW', 'IN_PROGRESS', 'RESOLVED', 'MINE', 'ITEMS'] as F[]).map((x) => (
          <button key={x} type="button" onClick={() => setF(x)} data-testid={`tk-f-${x}`}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${f === x ? 'border-accent bg-accent/10 text-accent' : 'border-edge'}`}>
            {t(`staff.tickets.f.${x}` as MsgKey)}{d && d.counts[x] ? <span className={`ms-1 ${x === 'NEW' ? 'rounded-full bg-danger px-1.5 text-white' : 'text-muted'}`}>{d.counts[x]}</span> : null}
          </button>
        ))}
      </div>
      {f === 'ITEMS' && <p className="mt-2 text-xs text-muted">{t('staff.tickets.itemsHint')}</p>}
      <div className="mt-3 space-y-2" data-testid="tk-list">
        {!d ? <p className="text-muted">{t('staff.loading')}</p> : d.items.length === 0 ? <p className="text-muted">{t('staff.tickets.none')}</p> : d.items.map((r) => (
          <a key={r.id} href={`/admin/tickets/${r.id}`} className="card block p-3 hover:border-accent/50" data-testid="tk-row">
            <div className="flex items-center justify-between gap-2">
              <b>{t(`staff.tickets.kind.${r.kind}` as MsgKey)}</b>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${pill(r.status)}`}>{t(`staff.tickets.st.${r.status}` as MsgKey)}{r.assignee ? ` · ${r.assignee}` : ''}</span>
            </div>
            {r.first && <div className="mt-1 line-clamp-2 text-sm">«{r.first}»</div>}
            <div className="mt-1 text-xs text-muted">
              №{r.number}{r.reference ? ` · ${r.reference}` : ''}{r.passenger ? ` · ${r.passenger}` : ''}{r.driver ? ` → ${r.driver}` : ''} · {t(`staff.tickets.by.${r.openedBy}` as MsgKey)} · {new Date(r.at).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' })}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
