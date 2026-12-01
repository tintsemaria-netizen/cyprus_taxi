import { prisma } from '@/lib/db';
import { createBooking } from '@/server/bookings';
import { createBookingSchema } from '@/lib/validation';
import { matchPrebookings } from '@/server/share';

const lca = { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' };
const lcaNear = { lat: 34.8790, lng: 33.6200, label: 'Larnaca Airport parking' };
const nic = { lat: 35.1667, lng: 33.3667, label: 'Nicosia, Eleftheria Sq.' };
const nic2 = { lat: 35.1750, lng: 33.3500, label: 'Nicosia, Makariou' };
const R = Date.now();
(async () => {
  const base = new Date(Date.now() + 6 * 3600_000); base.setMinutes(0, 0, 0);
  const mk = async (from: typeof lca, to: typeof lca, name: string, offMin: number) => {
    const r = await createBooking(createBookingSchema.parse({ pickup: from, dropoff: to, when: 'NOW', vClass: 'COMFORT', passengerCount: 1, luggageCount: 1, passengerName: name, phone: '+35799123456', shareOptIn: true, shareMaxExtraMin: 30 }), `pre-${R}-${name}`);
    if (!r.ok) throw new Error('create ' + r.code);
    const b = await prisma.booking.findUniqueOrThrow({ where: { reference: r.body.reference } });
    await prisma.dispatchJob.deleteMany({ where: { bookingId: b.id } });
    const at = new Date(base.getTime() + offMin * 60000);
    return prisma.booking.update({ where: { id: b.id }, data: { status: 'REQUESTED', fareCents: 6000, priceType: 'REGULATED_FIXED', scheduledAt: at,
      arriveFrom: new Date(at.getTime() + 30 * 60000), arriveBy: new Date(at.getTime() + 90 * 60000) } });
  };
  await mk(lca, nic, 'Елена', 0);
  await mk(lcaNear, nic2, 'Михаил', 10);
  console.log('matched', await matchPrebookings());
  process.exit(0);
})();
