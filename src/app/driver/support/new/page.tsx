'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { DriverSupportShell } from '@/components/support/DriverSupportShell';
import { TicketForm, type Kind } from '@/components/support/TicketParts';

// A new request of the driver (2026-11-30): from a trip («the passenger left something», a complaint) or «other».
const KINDS: Kind[] = ['FOUND_ITEM', 'COMPLAINT_PASSENGER', 'OTHER'];
export default function DriverNewTicket() {
  const { t } = useT();
  const router = useRouter();
  const [q, setQ] = useState<{ kind: Kind; booking: string | null } | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setQ({ kind: KINDS.find((x) => x === p.get('kind')) ?? 'OTHER', booking: p.get('booking') });
  }, []);
  return (
    <DriverSupportShell title={q ? t(`support.kind.${q.kind}` as MsgKey) : '…'} back="/driver/support">
      {q && <TicketForm base="/driver/tickets" viewer="DRIVER" kind={q.kind} bookingId={q.booking} done={(id) => router.replace(`/driver/support/${id}`)} />}
    </DriverSupportShell>
  );
}
