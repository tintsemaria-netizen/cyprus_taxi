'use client';

// The driver's own accountant (2026-11-30, operator): a private link from the driver opens his figures here,
// read-only, for any period. The token lives only in the link's #fragment; it is kept in this tab's
// sessionStorage and the fragment is taken off the address bar. Taken back by the driver → «link does not work».
import { useEffect, useState } from 'react';
import { Logo } from '@/components/Brand';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher';
import { PeriodFigures } from '@/components/reports/PeriodFigures';

export const dynamic = 'force-dynamic';

interface Head { name: string; vehicle: { plate: string; label: string } | null; email: string; commissionPct: number }
const KEY = 'ily-books-token';

export default function Page() {
  const { t } = useT();
  const [token, setToken] = useState<string | null>(null);
  const [head, setHead] = useState<Head | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    let tok = fromHash || null;
    try {
      if (fromHash) sessionStorage.setItem(KEY, fromHash);
      else tok = sessionStorage.getItem(KEY);
    } catch { /* private mode */ }
    if (fromHash) history.replaceState(null, '', window.location.pathname);
    if (!tok) { setGone(true); return; }
    setToken(tok);
    api<Head>('/books/head', { headers: { 'x-books-token': tok } }).then(setHead).catch(() => setGone(true));
  }, []);

  return (
    <div className="mx-auto min-h-[100dvh] max-w-lg p-4" data-testid="accountant-page">
      <div className="flex items-center justify-between gap-2">
        <Logo className="h-7" />
        <LanguageSwitcher />
      </div>
      {gone ? (
        <div className="card mt-6 p-4 text-sm" data-testid="accountant-gone">{t('driver.books.gone')}</div>
      ) : !head || !token ? (
        <p className="mt-6 text-muted">{t('common.loading')}</p>
      ) : (
        <>
          <h1 className="mt-4 text-xl font-bold">{t('driver.books.pageTitle', { name: head.name })}</h1>
          <p className="text-xs text-muted">{head.vehicle ? `${head.vehicle.label} · ${head.vehicle.plate} · ` : ''}{t('driver.books.viewOnly')}</p>
          <p className="mb-3 mt-1 text-xs text-muted">{t('driver.books.openFor', { email: head.email })}</p>
          <PeriodFigures base="/books" headers={{ 'x-books-token': token }} commissionPct={head.commissionPct} />
        </>
      )}
    </div>
  );
}
