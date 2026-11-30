import { describe, it, expect } from 'vitest';

// Card money (2026-11-30, operator): a fleet driver's card money goes to the fleet owner; a driver outside the fleet on
// one of its cars keeps his own. Who is owed is fixed on the trip (Assignment.payFleetId).
import { prisma } from '@/lib/db';
import { createBooking } from '@/server/bookings';
import { fleetPayouts, setFleetPayTo, markPayout, voidPayout, recordAutoPayout } from '@/server/fleet-payouts';
import { earningsSummary } from '@/server/driver/earnings';
import type { CreateBookingInput } from '@/lib/validation';

const input = (): CreateBookingInput => ({ pickup: { lat: 34.6706, lng: 33.0413, label: 'Marina' }, dropoff: { lat: 34.8751, lng: 33.6249, label: 'LCA' }, when: 'NOW', vClass: 'COMFORT', passengerCount: 1, passengerName: 'Fp', phone: '+35799123456' } as CreateBookingInput);
const RUN = `${Date.now()}`;
let n = 0;

async function cardTrip(driverId: string, vehicleId: string, payFleetId: string | null, cents: number, method = 'CARD_IN_APP') {
  const r = await createBooking(input(), `fp-${RUN}-${++n}`);
  if (!r.ok) throw new Error('create failed');
  const b = (await prisma.booking.findUnique({ where: { reference: r.body.reference } }))!;
  await prisma.assignment.create({ data: { bookingId: b.id, driverId, vehicleId, driverPublicName: driverId.slice(0, 4), driverPhone: 'x', vehiclePlate: 'x', vehicleMake: 'x', vehicleModel: 'x', vehicleColor: 'x', vehicleClass: 'COMFORT', actor: 'SYSTEM', reason: 'completed', endedAt: new Date(), payFleetId } });
  await prisma.booking.update({ where: { id: b.id }, data: { status: 'COMPLETED' } });
  await prisma.fare.create({ data: { bookingId: b.id, priceType: 'REGULATED_FIXED', currency: 'EUR', estimateCents: cents, waitingCents: 0, finalCents: cents, basis: '{}', paymentMethod: method, paymentStatus: 'PENDING' } });
  return b.id;
}

describe('fleet card payouts', () => {
  it('fleet drivers → the owner; others on the fleet cars → themselves; cash stays with the driver', async () => {
    const maria = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria' }, include: { bindings: { where: { endedAt: null } } } });
    const andreas = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Andreas' }, include: { bindings: { where: { endedAt: null } } } });
    const owner = await prisma.staffUser.create({ data: { login: `fpo-${RUN}`, passwordHash: 'x', role: 'FLEET_OWNER', displayName: 'Owner' } });
    const fleet = await prisma.fleet.create({ data: { name: `FP ${RUN}`, ownerId: owner.id } });
    const carA = andreas.bindings[0].vehicleId;
    const prevCarFleet = (await prisma.vehicle.findUniqueOrThrow({ where: { id: carA } })).fleetId;
    const t0 = new Date(Date.now() - 60_000);
    try {
      await prisma.vehicle.update({ where: { id: carA }, data: { fleetId: fleet.id } }); // Andreas drives the fleet's car, not a member
      await cardTrip(maria.id, maria.bindings[0].vehicleId, fleet.id, 2000);
      await cardTrip(maria.id, maria.bindings[0].vehicleId, fleet.id, 1500, 'CASH_TO_DRIVER');
      await cardTrip(andreas.id, carA, null, 3000);
      const v = await fleetPayouts(fleet.id, t0, new Date(Date.now() + 60_000));
      expect(v.totals).toMatchObject({ trips: 2, cardCents: 2000, cashCents: 1500, totalCents: 3500 });
      expect(v.drivers).toHaveLength(1);
      expect(v.guests).toEqual([expect.objectContaining({ driverId: andreas.id, cardCents: 3000 })]);

      const s = await earningsSummary(maria.id, t0, new Date(Date.now() + 60_000));
      expect(s.byCurrency.find((c) => c.currency === 'EUR')).toMatchObject({ cardCents: 2000, cardToFleetCents: 2000 });
      const a = await earningsSummary(andreas.id, t0, new Date(Date.now() + 60_000));
      expect(a.byCurrency.find((c) => c.currency === 'EUR')).toMatchObject({ cardCents: 3000, cardToFleetCents: 0 });

      expect(await setFleetPayTo(fleet.id, 'CY17 0020 0128 0000 0012 0052 7601', 'X')).toEqual({ error: 'IBAN' });
      expect(await setFleetPayTo(fleet.id, 'CY17 0020 0128 0000 0012 0052 7600', 'Owner Ltd')).toEqual({ ok: true });
      // «Выплачено»: any number of marks; a mistaken one is cancelled, not counted.
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Nicosia' }).format(new Date());
      expect(await markPayout(fleet.id, owner.id, { fromDay: day, toDay: '2000-01-01', amountCents: 100 })).toEqual({ error: 'DAYS' });
      const m1 = await markPayout(fleet.id, owner.id, { fromDay: day, toDay: day, amountCents: 1500, note: 'tr 1' });
      const m2 = await markPayout(fleet.id, owner.id, { fromDay: day, toDay: day, amountCents: 999 });
      if ('error' in m1 || 'error' in m2) throw new Error('mark failed');
      expect((await fleetPayouts(fleet.id, t0, new Date(Date.now() + 60_000))).paidCents).toBe(2499);
      expect(await voidPayout(fleet.id, m2.payout.id, owner.id)).toBe(true);
      expect(await voidPayout(fleet.id, m2.payout.id, owner.id)).toBe(false);
      const after = await fleetPayouts(fleet.id, t0, new Date(Date.now() + 60_000));
      expect(after.paidCents).toBe(1500);
      expect(after.paid).toEqual([expect.objectContaining({ amountCents: 1500, note: 'tr 1', auto: false })]);
      // The owner is told (push in his language).
      expect(await prisma.notificationOutbox.count({ where: { dedupeKey: `fleetpaid:${m1.payout.id}`, audience: `STAFF:${owner.id}` } })).toBe(1);
      // Automatic payout: written by itself, the same bank id twice = once.
      const ref = `bank-${RUN}`;
      const a1 = await recordAutoPayout({ fleetId: fleet.id, fromDay: day, toDay: day, amountCents: 500, providerRef: ref });
      const a2 = await recordAutoPayout({ fleetId: fleet.id, fromDay: day, toDay: day, amountCents: 500, providerRef: ref });
      if ('error' in a1 || 'error' in a2) throw new Error('auto failed');
      expect(a1.duplicate).toBe(false); expect(a2.duplicate).toBe(true);
      const withAuto = await fleetPayouts(fleet.id, t0, new Date(Date.now() + 60_000));
      expect(withAuto.paidCents).toBe(2000);
      expect(withAuto.paid.filter((p) => p.auto)).toHaveLength(1);
      expect((await fleetPayouts(fleet.id, t0, new Date())).payTo).toEqual({ iban: 'CY17002001280000001200527600', ibanHolder: 'Owner Ltd' });
    } finally {
      await prisma.vehicle.update({ where: { id: carA }, data: { fleetId: prevCarFleet } });
      await prisma.assignment.updateMany({ where: { payFleetId: fleet.id }, data: { payFleetId: null } });
      await prisma.notificationOutbox.deleteMany({ where: { audience: `STAFF:${owner.id}` } });
      await prisma.fleet.delete({ where: { id: fleet.id } });
      await prisma.staffUser.delete({ where: { id: owner.id } });
    }
  });
});
