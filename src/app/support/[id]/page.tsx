'use client';

import { use } from 'react';
import { PassengerTopBar } from '@/components/PassengerTopBar';
import { BackArrow } from '@/components/BackArrow';
import { TicketThread } from '@/components/support/TicketParts';

// One request of the passenger (2026-11-30): the thread with the driver (lost item) or with IL-Y support.
export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="min-h-[100dvh]">
      <PassengerTopBar back={false} />
      <main className="mx-auto max-w-xl px-5 py-4">
        <BackArrow className="-ms-2 mb-1" fallback="/support" />
        <TicketThread base="/passenger/tickets" viewer="PASSENGER" id={id} />
      </main>
    </div>
  );
}
