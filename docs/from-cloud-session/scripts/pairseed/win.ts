import { prisma } from '@/lib/db';
(async () => {
  const g = (await prisma.shareGroup.findFirst({ orderBy: { createdAt: 'desc' } }))!;
  const now = Date.now(); const r5 = (ms: number) => new Date(Math.round(ms / 300000) * 300000);
  await prisma.booking.update({ where: { id: g.guestBookingId }, data: { arriveFrom: r5(now + 20 * 60000), arriveBy: r5(now + 110 * 60000) } });
  await prisma.booking.update({ where: { id: g.hostBookingId }, data: { arriveFrom: r5(now + 15 * 60000), arriveBy: r5(now + 100 * 60000) } });
  console.log(g.status);
  process.exit(0);
})();
