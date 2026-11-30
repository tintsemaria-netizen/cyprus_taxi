'use client';

// «Пригласить водителя» (2026-11-30, operator): a driver joins a fleet only by the owner's invitation — a link for his
// phone number. He brings only his own documents; the admin checks them; then he is in the fleet.
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

interface Inv { id: string; phone: string; createdAt: string; expiresAt: string; state: string }

export function FleetInvites() {
  const { t, fmt } = useT();
  const [items, setItems] = useState<Inv[]>([]);
  const [phone, setPhone] = useState('');
  const [made, setMade] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<{ items: Inv[] }>('/fleet/invites').then((r) => setItems(r.items)).catch(() => {}), []);
  useEffect(() => { void load(); }, [load]);
  useRefreshOnReturn(load);

  async function create() {
    setMsg(null); setBusy(true); setCopied(false);
    try { const r = await api<{ link: string }>('/fleet/invites', { method: 'POST', body: { phone } }); setMade(r.link); setPhone(''); await load(); }
    catch (e) { const c = e instanceof ApiRequestError ? e.body.fieldErrors?.phone : null; setMsg(c === 'ALREADY' ? t('staff.fleetInv.already') : t('staff.fleetInv.badPhone')); }
    finally { setBusy(false); }
  }
  async function copy() { if (!made) return; try { await navigator.clipboard.writeText(made); setCopied(true); } catch { /* no clipboard */ } }
  async function share() { if (!made) return; try { await navigator.share?.({ text: made }); } catch { /* cancelled */ } }
  async function cancel(i: Inv) { await api(`/fleet/invites/${i.id}`, { method: 'DELETE' }).catch(() => null); await load(); }

  return (
    <section className="card mt-4 p-4" data-testid="fleet-invites">
      <h2 className="font-semibold">➕ {t('staff.fleetInv.title')}</h2>
      <p className="mt-1 text-xs text-muted">{t('staff.fleetInv.hint')}</p>
      <div className="mt-3 flex gap-2">
        <input className="field flex-1" dir="ltr" inputMode="tel" placeholder="+357 99 123456" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label={t('staff.fleetInv.phone')} data-testid="inv-phone" />
        <button type="button" className="btn-primary !min-h-[44px] shrink-0 !px-3 !py-2 text-sm" disabled={busy || phone.replace(/\D/g, '').length < 7} onClick={() => void create()} data-testid="inv-send">{t('staff.fleetInv.send')}</button>
      </div>
      {msg && <p className="mt-2 text-sm text-danger">{msg}</p>}
      {made && (
        <div className="mt-3 rounded-[12px] border border-accent/50 bg-accent/10 p-3 text-sm" data-testid="inv-made">
          <div>{t('staff.fleetInv.link')}</div>
          <div className="mt-2 break-all rounded-[8px] bg-page px-2 py-1.5 font-mono text-[11px]" dir="ltr">{made}</div>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => void copy()}>{copied ? `✓ ${t('staff.fleetInv.copied')}` : t('staff.fleetInv.copy')}</button>
            {typeof navigator !== 'undefined' && 'share' in navigator && <button type="button" className="btn-secondary flex-1" onClick={() => void share()}>{t('staff.fleetInv.share')}</button>}
          </div>
        </div>
      )}
      <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{t('staff.fleetInv.list')}</div>
      <div className="mt-1 divide-y divide-edge" data-testid="inv-list">
        {items.length === 0 && <p className="py-2 text-sm text-muted">{t('staff.fleetInv.none')}</p>}
        {items.map((i) => (
          <div key={i.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="min-w-0 flex-1"><span className="font-mono" dir="ltr">{i.phone}</span>
              <span className="block text-xs text-muted">{t(`staff.fleetInv.st.${i.state}` as MsgKey)}{i.state === 'OPEN' ? ` · ${t('staff.fleetInv.until', { date: fmt.date(i.expiresAt) })}` : ''}</span></span>
            {i.state === 'OPEN' && <button type="button" className="shrink-0 text-xs text-danger" onClick={() => void cancel(i)}>{t('staff.fleetInv.cancel')}</button>}
          </div>
        ))}
      </div>
    </section>
  );
}
