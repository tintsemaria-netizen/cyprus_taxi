import { prisma } from '@/lib/db';
(async () => {
  const g = (await prisma.shareGroup.findFirst({ orderBy: { createdAt: 'desc' } }))!;
  for (const id of [g.hostBookingId, g.guestBookingId]) {
    const b = await prisma.booking.findUniqueOrThrow({ where: { id } });
    const ev = await prisma.bookingEvent.findMany({ where: { bookingId: id }, orderBy: { createdAt: 'asc' } });
    console.log(b.passengerName, b.status, ev.map((e) => e.eventType + ':' + String(JSON.stringify((e as any).payload ?? (e as any).data ?? "")).slice(0, 100)).join(' | '));
  }
  const se = await prisma.bookingEvent.findMany({ where: { aggregateId: g.id } as never }).catch(() => []);
  console.log(se);
  process.exit(0);
})();
