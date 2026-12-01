import { prisma } from '@/lib/db';
import { trackingView } from '@/server/views';
import { reachMinutes } from '@/server/dispatch/preassign';
(async () => {
  const b = await prisma.booking.findFirst({ where: { passengerName: 'Nikos' }, orderBy: { createdAt: 'desc' } });
  const a = await prisma.assignment.findFirst({ where: { activeBookingId: b!.id } });
  console.log('status', b!.status, 'queued', a?.queuedDriverId);
  console.log('reach', await reachMinutes(a!.driverId, { lat: b!.pickupLat, lng: b!.pickupLng }).catch((e) => String(e)));
  const v = await trackingView(b!.id);
  console.log('eta', v?.pickupEtaMin, v?.pickupEta, v?.finishingNearby, v?.location?.freshness);
  process.exit(0);
})();
