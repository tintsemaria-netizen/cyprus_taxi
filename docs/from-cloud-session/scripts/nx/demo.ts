import { prisma } from '@/lib/db';
import { createBooking } from '@/server/bookings';
import { runOnce } from '@/server/dispatch/worker';
import { acceptOffer, getDriverActiveOffer } from '@/server/dispatch/offers';
import type { CreateBookingInput } from '@/lib/validation';
const marina = { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' };
const D = { lat: 34.6906, lng: 33.0413, label: 'Agiou Andreou 210, Limassol' };
const P = { lat: 34.6906, lng: 33.0457, label: 'Anexartisias 45, Limassol' };
const lca = { lat: 34.8751, lng: 33.6249, label: 'Larnaca Airport (LCA)' };
const inp = (p: typeof marina, d: typeof marina, name: string): CreateBookingInput => ({ pickup: p, dropoff: d, when: 'NOW', vClass: 'COMFORT', passengerCount: 1, passengerName: name, phone: '+35799123456' } as CreateBookingInput);
async function at(id: string, lat: number, lng: number) { const now = new Date(); await prisma.latestDriverLocation.upsert({ where: { driverId: id }, update: { lat, lng, accuracyM: 8, sampledAt: now, receivedAt: now, gpsSession: 'demo', sequence: Date.now() % 1e9 }, create: { driverId: id, lat, lng, accuracyM: 8, sampledAt: now, receivedAt: now, gpsSession: 'demo', sequence: Date.now() % 1e9 } }); }
(async () => {
  const a = (await prisma.driver.findFirst({ where: { publicName: 'Andreas' } }))!;
  await prisma.driver.updateMany({ where: { publicName: { in: ['Maria', 'Petros'] } }, data: { onDuty: false, available: false } });
  const olds = await prisma.assignment.findMany({ where: { driverId: a.id, activeBookingId: { not: null } } });
  for (const o of olds) { await prisma.assignment.update({ where: { id: o.id }, data: { endedAt: new Date(), activeBookingId: null, activeDriverId: null, activeVehicleId: null, queuedDriverId: null } }); await prisma.booking.update({ where: { id: o.bookingId }, data: { status: 'CANCELED' } }); }
  await prisma.driverOffer.updateMany({ where: { activeDriverId: a.id }, data: { status: 'CANCELED', activeBookingId: null, activeDriverId: null } });
  await prisma.driver.update({ where: { id: a.id }, data: { onDuty: true, available: true } });
  await at(a.id, marina.lat + 0.001, marina.lng);
  const r1 = await createBooking(inp(marina, D, 'Elena'), `demo-${Date.now()}-1`); if (!r1.ok) throw new Error(JSON.stringify(r1));
  for (let i = 0; i < 10 && !(await getDriverActiveOffer(a.id)); i++) { await runOnce(); }
  await acceptOffer((await getDriverActiveOffer(a.id))!.offerId, a.id);
  const b1 = (await prisma.booking.findUnique({ where: { reference: r1.body.reference } }))!;
  await prisma.booking.update({ where: { id: b1.id }, data: { status: 'IN_PROGRESS' } });
  await at(a.id, D.lat - 0.0126, D.lng);
  const r2 = await createBooking(inp(P, lca, 'Nikos'), `demo-${Date.now()}-2`); if (!r2.ok) throw new Error(JSON.stringify(r2));
  for (let i = 0; i < 10 && !(await getDriverActiveOffer(a.id)); i++) { await runOnce(); }
  const o2 = await getDriverActiveOffer(a.id);
  if (o2) await prisma.driverOffer.update({ where: { id: o2.offerId }, data: { expiresAt: new Date(Date.now() + 120_000) } });
  console.log('TRACK', r2.body.tracking.token);
  process.exit(0);
})();
