'use client';

import { useT } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';

// «Доступ временно закрыт» (2026-11-30, operator mockup s05): what a blocked driver / client sees, with the reason and
// the end time. The trips (and the driver's earnings) stay open; «Write to support» opens a request.
export function BlockedWindow({ block, who, onTrips }: { block: { reason: string; until: string | null }; who: 'DRIVER' | 'PASSENGER'; onTrips: () => void }) {
  const { t, locale } = useT();
  const when = block.until ? new Date(block.until).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' }) : null;
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-page/95 p-5" role="dialog" aria-modal="true" data-testid="blocked-window">
      <div className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto text-center">
        <div className="text-5xl" aria-hidden>⏸</div>
        <h2 className="mt-3 text-xl font-bold">{t('support.block.title')}</h2>
        <p className="mt-1 text-sm">{when ? t('support.block.until', { when }) : t('support.block.forever')}</p>
        <div className="card mt-4 p-3 text-start">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{t('support.block.reason')}</div>
          <div className="mt-1" data-testid="blocked-reason">{block.reason}</div>
        </div>
        <p className="mt-3 text-sm text-muted">{t(who === 'DRIVER' ? 'support.block.driverNote' : 'support.block.passengerNote')}</p>
        <a href={who === 'DRIVER' ? '/driver/support/new?kind=OTHER' : '/support/new?kind=OTHER'} className="btn-primary mt-5 w-full">{t('support.block.support')}</a>
        <button type="button" className="mt-2 w-full rounded-[12px] border border-edge px-4 py-2.5 text-sm" onClick={onTrips} data-testid="blocked-trips">
          {t(who === 'DRIVER' ? 'support.block.trips' : 'support.block.paxTrips')}
        </button>
      </div>
    </div>
  );
}
