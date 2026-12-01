import { prisma } from '@/lib/db';
(async () => {
  const g = (await prisma.shareGroup.findFirst({ orderBy: { createdAt: 'desc' } }))!;
  await prisma.booking.update({ where: { id: g.hostBookingId }, data: { note: 'Большой чемодан и детское кресло', flightNumber: 'A3612' } });
  console.log(g.status); process.exit(0);
})();
