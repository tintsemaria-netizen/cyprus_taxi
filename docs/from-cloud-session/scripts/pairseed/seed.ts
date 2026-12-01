import { prisma } from '@/lib/db';
import { createBooking } from '@/server/bookings';
import { assignBooking, changeStatus } from '@/server/assignments';
import { arriveAtPickup, startTrip } from '@/server/dispatch/lifecycle';
import { tryLiveShare, answerShare } from '@/server/share';
import { createBookingSchema } from '@/lib/validation';

const lca = { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' };
const lcaNear = { lat: 34.8790, lng: 33.6200, label: 'Larnaca Airport parking' };
const nic = { lat: 35.1667, lng: 33.3667, label: 'Nicosia, Eleftheria Sq.' };
const nic2 = { lat: 35.1750, lng: 33.3500, label: 'Nicosia, Makariou' };
const R = Date.now();
async function main() {
  const d = (await prisma.driver.findFirst({ where: { publicName: 'Andreas' }, include: { bindings: { where: { endedAt: null } } } }))!;
  const busy = await prisma.assignment.findMany({ where: { driverId: d.id, activeBookingId: { not: null } } });
  if (busy.length) { console.log('andreas busy', busy.map((a) => a.bookingId)); }
  await prisma.driver.update({ where: { id: d.id }, data: { onDuty: true, available: true, active: true, acceptsShared: true } });
  const now = new Date();
  const loc = { lat: lca.lat, lng: lca.lng, accuracyM: 8, sampledAt: now, receivedAt: now, gpsSession: `seed-${R}`, sequence: 1 };
  await prisma.latestDriverLocation.upsert({ where: { driverId: d.id }, update: loc, create: { driverId: d.id, ...loc } });
  const mk = async (from: typeof lca, to: typeof lca, name: string) => {
    const r = await createBooking(createBookingSchema.parse({ pickup: from, dropoff: to, when: 'NOW', vClass: 'COMFORT', passengerCount: 1, luggageCount: 1, passengerName: name, phone: '+35799123456', shareOptIn: true, shareMaxExtraMin: 25 }), `seed-${R}-${name}`);
    if (!r.ok) throw new Error('create ' + r.code);
    return prisma.booking.update({ where: { reference: r.body.reference }, data: { fareCents: 6000, priceType: 'REGULATED_FIXED' } });
  };
  const host = await mk(lca, nic, 'Елена');
  await prisma.dispatchJob.deleteMany({ where: { bookingId: host.id } });
  const a = await assignBooking({ bookingId: host.id, driverId: d.id, vehicleId: d.bindings[0].vehicleId, expectedRevision: host.revision, actorId: 'seed', acknowledgeNoGps: true });
  if (!a.ok) throw new Error('assign ' + a.code);
  await changeStatus({ bookingId: host.id, to: 'EN_ROUTE', expectedRevision: a.revision, actor: 'DRIVER', driverId: d.id });
  const guest = await mk(lcaNear, nic2, 'Михаил');
  await prisma.dispatchJob.deleteMany({ where: { bookingId: guest.id } });
  console.log('share', await tryLiveShare(guest.id));
  const g = (await prisma.shareGroup.findFirst({ where: { guestBookingId: guest.id } }))!;
  await answerShare(g.id, { kind: 'DRIVER', driverId: d.id }, true);
  await answerShare(g.id, { kind: 'PASSENGER', bookingId: host.id }, true);
  console.log('plan', JSON.stringify((await prisma.shareGroup.findUniqueOrThrow({ where: { id: g.id } })).plan));
  let h = await prisma.booking.findUniqueOrThrow({ where: { id: host.id } });
  console.log('arrive', (await arriveAtPickup(host.id, d.id, h.revision)).ok);
  h = await prisma.booking.findUniqueOrThrow({ where: { id: host.id } });
  console.log('start', (await startTrip(host.id, d.id, h.revision, '')).ok);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
