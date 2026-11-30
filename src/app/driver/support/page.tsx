'use client';

import { useT } from '@/i18n/I18nProvider';
import { DriverSupportShell } from '@/components/support/DriverSupportShell';
import { TicketList } from '@/components/support/TicketParts';

// «Мои обращения» of the driver (2026-11-30): found items, complaints, other requests to IL-Y.
export default function DriverTickets() {
  const { t } = useT();
  return (
    <DriverSupportShell title={t('support.menu')} back="/driver">
      <a href="/driver/support/new?kind=OTHER" className="btn-primary mb-3 w-full" data-testid="driver-ticket-new">✉️ {t('support.bot.human')}</a>
      <div className="card px-4"><TicketList base="/driver/tickets" href={(id) => `/driver/support/${id}`} /></div>
    </DriverSupportShell>
  );
}
