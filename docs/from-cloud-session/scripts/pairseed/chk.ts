import { prisma } from '@/lib/db';
import { driverCurrentTrip } from '@/server/views';
(async () => {
  const d = (await prisma.driver.findFirst({ where: { publicName: 'Andreas' } }))!;
  const gs = await prisma.shareGroup.findMany({ where: { driverId: d.id }, orderBy: { createdAt: 'desc' }, take: 2 });
  console.log(gs.map((g) => [g.status, g.closeReason ?? '', g.activeHostBookingId, g.activeGuestBookingId]));
  const v = await driverCurrentTrip(d.id);
  console.log(v.trip?.bookingId, v.trip?.status, !!v.coRider, JSON.stringify(v.pair)?.slice(0, 200));
  process.exit(0);
})();
