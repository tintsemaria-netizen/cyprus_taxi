'use client';

import { use } from 'react';
import { useT } from '@/i18n/I18nProvider';
import { DriverSupportShell } from '@/components/support/DriverSupportShell';
import { TicketThread } from '@/components/support/TicketParts';

// One request of the driver (2026-11-30): the thread with the passenger (found / lost item) or with IL-Y support.
export default function DriverTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useT();
  return (
    <DriverSupportShell title={t('support.menu')} back="/driver/support">
      <TicketThread base="/driver/tickets" viewer="DRIVER" id={id} />
    </DriverSupportShell>
  );
}
