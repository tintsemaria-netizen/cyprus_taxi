import { prisma } from '@/lib/db';
import { cancelBooking } from '@/server/bookings';
(async () => {
  const d = (await prisma.driver.findFirst({ where: { publicName: 'Andreas' } }))!;
  const asg = await prisma.assignment.findMany({ where: { driverId: d.id, activeBookingId: { not: null } } });
  for (const a of asg) {
    await prisma.$transaction([
      prisma.booking.update({ where: { id: a.bookingId }, data: { status: 'CANCELED' } }),
      prisma.assignment.update({ where: { id: a.id }, data: { activeBookingId: null, activeDriverId: null, activeVehicleId: null } }),
    ]);
  }
  console.log('cleared', asg.length, typeof cancelBooking);
  process.exit(0);
})();
