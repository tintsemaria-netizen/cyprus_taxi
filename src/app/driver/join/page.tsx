'use client';

// A fleet's invitation (2026-11-30, operator: «владелец приглашает, по пригласительному он входит в автопарк»).
// The link's #token is read here, shown as «fleet X invites you», kept in this tab and taken to the registration:
// he signs in with the invited phone number and fills in only his own documents.
import { useEffect, useState } from 'react';
import { Logo } from '@/components/Brand';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher';
import { JOIN_KEY } from '@/lib/fleet-join-key';

export const dynamic = 'force-dynamic';

export default function Page() {
  const { t } = useT();
  const [inv, setInv] = useState<{ fleet: string; phone: string } | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const tok = window.location.hash.slice(1);
    if (tok) { try { sessionStorage.setItem(JOIN_KEY, tok); } catch { /* private mode */ } history.replaceState(null, '', window.location.pathname); }
    let saved: string | null = tok || null;
    try { saved = saved ?? sessionStorage.getItem(JOIN_KEY); } catch { /* */ }
    if (!saved) { setGone(true); return; }
    api<{ fleet: string; phone: string }>('/fleet-invite', { method: 'POST', body: { token: saved } }).then(setInv).catch(() => setGone(true));
  }, []);
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-sm flex-col justify-center p-4" data-testid="fleet-join">
      <div className="mb-6 flex items-center justify-between"><Logo className="h-8" /><LanguageSwitcher /></div>
      {gone ? <div className="card p-5 text-sm" data-testid="join-gone">{t('driverReg.fleet.joinGone')}</div> : !inv ? <p className="text-muted">{t('common.loading')}</p> : (
        <div className="card space-y-3 p-5">
          <h1 className="text-xl font-bold">🏢 {t('driverReg.fleet.joinTitle')}</h1>
          <p className="text-sm">{t('driverReg.fleet.joinBody', { fleet: inv.fleet, phone: inv.phone })}</p>
          <p className="text-sm text-muted">{t('driverReg.fleet.joinNeed')}</p>
          <p className="text-xs text-muted">{t('driverReg.fleet.joinNewAccount')}</p>
          <a href="/driver/register" className="btn-primary block w-full text-center" data-testid="join-go">{t('driverReg.fleet.joinGo')}</a>
        </div>
      )}
    </div>
  );
}
