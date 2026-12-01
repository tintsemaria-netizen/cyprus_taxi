import { prisma } from '@/lib/db';
(async () => {
  const g = (await prisma.shareGroup.findFirst({ orderBy: { createdAt: 'desc' } }))!;
  await prisma.assignment.updateMany({ where: { bookingId: g.guestBookingId }, data: { activeBookingId: null, activeDriverId: null, activeVehicleId: null } });
  await prisma.booking.update({ where: { id: g.guestBookingId }, data: { status: 'CANCELED' } });
  await prisma.shareGroup.update({ where: { id: g.id }, data: { status: 'ENDED' } });
  console.log('single'); process.exit(0);
})();
