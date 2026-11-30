'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PassengerTopBar } from '@/components/PassengerTopBar';
import { BackArrow } from '@/components/BackArrow';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { TicketForm, type Kind } from '@/components/support/TicketParts';

// A new request from the passenger (2026-11-30): from the bot («talk to a person») or from a trip («Report a problem»).
const KINDS: Kind[] = ['LOST_ITEM', 'PRICE', 'COMPLAINT_DRIVER', 'OTHER'];
export default function NewTicket() {
  const { t } = useT();
  const router = useRouter();
  const [q, setQ] = useState<{ kind: Kind; booking: string | null; topic: string | null } | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const k = KINDS.find((x) => x === p.get('kind')) ?? 'OTHER';
    setQ({ kind: k, booking: p.get('booking'), topic: p.get('topic') });
  }, []);
  return (
    <div className="min-h-[100dvh]">
      <PassengerTopBar back={false} />
      <main className="mx-auto max-w-xl px-5 py-6">
        <div className="mb-4 flex items-center gap-1"><BackArrow className="-ms-2" fallback="/support" />
          <h1 className="text-xl font-bold">{q ? t(`support.kind.${q.kind}` as MsgKey) : '…'}</h1></div>
        {q && <TicketForm base="/passenger/tickets" viewer="PASSENGER" kind={q.kind} bookingId={q.booking} botTopic={q.topic} done={(id) => router.replace(`/support/${id}`)} />}
      </main>
    </div>
  );
}
