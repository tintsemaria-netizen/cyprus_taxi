'use client';

// «Мой бухгалтер» (2026-11-30, operator): the driver gives his own accountant read-only access to his figures by
// e-mail, and can take it back. Opened from «Заработок». The accountant chooses the periods himself (/accountant).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { BackArrow } from '@/components/BackArrow';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

interface Access { id: string; email: string; createdAt: string; lastSeenAt: string | null }

export function DriverBooks({ onBack }: { onBack: () => void }) {
  const { t, fmt } = useT();
  const [items, setItems] = useState<Access[] | null>(null);
  const [max, setMax] = useState(3);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [made, setMade] = useState<{ link: string; emailed: boolean; email: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try { const r = await api<{ items: Access[]; max: number }>('/driver/books'); setItems(r.items); setMax(r.max); } catch { setItems([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, []); // opens at its top, not where «Заработок» was scrolled
  useRefreshOnReturn(load);

  async function add() {
    setMsg(null); setBusy(true); setCopied(false);
    try {
      const r = await api<{ link: string; emailed: boolean; access: Access }>('/driver/books', { method: 'POST', body: { email } });
      setMade({ link: r.link, emailed: r.emailed, email: r.access.email });
      setEmail('');
      await load();
      top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.body.fieldErrors?.email : null;
      setMsg(code === 'LIMIT' ? t('driver.books.limit', { max }) : code === 'EMAIL' ? t('driver.books.badEmail') : t('driver.detail.loadFailed'));
    } finally { setBusy(false); }
  }
  async function revoke(a: Access) {
    if (!window.confirm(t('driver.books.revokeConfirm', { email: a.email }))) return;
    await api(`/driver/books/${a.id}`, { method: 'DELETE' }).catch(() => null);
    if (made?.email === a.email) setMade(null);
    await load();
  }
  async function copy() {
    if (!made) return;
    try { await navigator.clipboard.writeText(made.link); setCopied(true); } catch { setCopied(false); }
  }

  return (
    <div className="space-y-3" data-testid="driver-books" ref={top}>
      <div className="flex items-center gap-1">
        <BackArrow onBack={onBack} className="-ms-2" />
        <h1 className="min-w-0 truncate text-xl font-semibold">{t('driver.books.title')}</h1>
      </div>
      <p className="text-sm text-muted">{t('driver.books.intro')}</p>

      {made && (
        <div className="rounded-[12px] border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="books-made">
          <div className="font-semibold">{made.emailed ? t('driver.books.emailed', { email: made.email }) : t('driver.books.notEmailed')}</div>
          <div className="mt-2 break-all rounded-[8px] bg-page px-2 py-1.5 font-mono text-[11px]" dir="ltr">{made.link}</div>
          <button type="button" className="btn-secondary mt-2 w-full" onClick={() => void copy()} data-testid="books-copy">{copied ? `✓ ${t('driver.books.copied')}` : t('driver.books.copy')}</button>
          <p className="mt-1 text-[11px] text-muted">{t('driver.books.private')}</p>
        </div>
      )}

      <div className="card space-y-2 p-4">
        <label className="block text-sm">{t('driver.books.emailLabel')}
          <input type="email" inputMode="email" autoCapitalize="none" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="accountant@example.com" data-testid="books-email" dir="ltr" />
        </label>
        {msg && <p className="text-sm text-danger" data-testid="books-msg">{msg}</p>}
        <button type="button" className="btn-primary w-full" disabled={busy || !email.trim()} onClick={() => void add()} data-testid="books-add">{t('driver.books.add')}</button>
        <p className="text-[11px] text-muted">{t('driver.books.sees')}</p>
      </div>

      <div className="space-y-2" data-testid="books-list">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t('driver.books.listTitle')}</div>
        {items === null ? <p className="text-sm text-muted">{t('common.loading')}</p> : items.length === 0 ? <p className="text-sm text-muted">{t('driver.books.empty')}</p> : items.map((a) => (
          <div key={a.id} className="card flex items-center gap-3 p-3 text-sm" data-testid="books-row">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium" dir="ltr">{a.email}</div>
              <div className="text-xs text-muted">{t('driver.books.since', { date: fmt.date(a.createdAt) })} · {a.lastSeenAt ? t('driver.books.lastSeen', { date: fmt.date(a.lastSeenAt) }) : t('driver.books.never')}</div>
            </div>
            <button type="button" className="shrink-0 text-xs text-danger" onClick={() => void revoke(a)} data-testid="books-revoke">{t('driver.books.revoke')}</button>
          </div>
        ))}
      </div>
    </div>
  );
}
