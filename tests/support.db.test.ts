import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { createBooking } from '@/server/bookings';
import { createBookingSchema } from '@/lib/validation';
import { hashPassword } from '@/lib/auth';
import { createTicket, threadFor, postMine, escalate, listMine, staffList, staffReply, staffThread } from '@/server/support';

// Support tickets (2026-11-30, operator): lost / found items between the passenger and the driver of the trip,
// complaints the other side never sees, the 48-hour window, the call after 10 minutes, staff replies and notes.
const dbUrl = process.env.DATABASE_URL || '';
const RUN = `${Date.now()}`;
let n = 0, paxId = '', otherPaxId = '', drvId = '', drvPhone = '', adminId = '';
const made: string[] = [];

async function trip(endedAgoMs = 60_000) {
  const r = await createBooking(createBookingSchema.parse({ pickup: { lat: 34.67, lng: 33.04, label: 'Marina' }, dropoff: { lat: 34.87, lng: 33.62, label: 'Airport' }, when: 'NOW', vClass: 'COMFORT', passengerCount: 1, passengerName: 'Anna', phone: '+35799111222' }), `sup-${RUN}-${++n}`);
  if (!r.ok) throw new Error('create');
  const b = await prisma.booking.update({ where: { reference: r.body.reference }, data: { passengerId: paxId, status: 'COMPLETED' } });
  const d = (await prisma.driver.findUniqueOrThrow({ where: { id: drvId }, include: { bindings: { where: { endedAt: null } } } }));
  await prisma.assignment.create({ data: { bookingId: b.id, driverId: drvId, vehicleId: d.bindings[0].vehicleId, driverPublicName: 'Maria', driverPhone: drvPhone, vehiclePlate: 'P', vehicleMake: 'M', vehicleModel: 'M', vehicleColor: 'C', vehicleClass: 'COMFORT', actor: 't', endedAt: new Date(Date.now() - endedAgoMs), reason: 'completed' } });
  made.push(b.id);
  return b;
}

beforeAll(async () => {
  if (!new URL(dbUrl).pathname.endsWith('_test')) throw new Error('Refusing: not a _test database.');
  paxId = (await prisma.passenger.create({ data: { email: `sup-${RUN}@example.test`, name: 'Anna', passwordHash: await hashPassword('x-12345678') } })).id;
  otherPaxId = (await prisma.passenger.create({ data: { email: `sup2-${RUN}@example.test`, name: 'Other' } })).id;
  const m = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria', bindings: { some: { endedAt: null } } } });
  drvId = m.id; drvPhone = m.phone;
  adminId = (await prisma.staffUser.findUniqueOrThrow({ where: { login: 'admin' } })).id;
});
afterAll(async () => {
  await prisma.supportTicket.deleteMany({ where: { bookingId: { in: made } } });
  await prisma.supportTicket.deleteMany({ where: { passengerId: { in: [paxId, otherPaxId] } } });
  await prisma.notificationOutbox.deleteMany({ where: { tag: { startsWith: 'support-' } } });
  await prisma.assignment.deleteMany({ where: { bookingId: { in: made } } });
  for (const t of ['bookingEvent', 'dispatchJob', 'trackingGrant', 'idempotencyReceipt'] as const) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any)[t].deleteMany({ where: { bookingId: { in: made } } }).catch(() => {});
  }
  await prisma.booking.deleteMany({ where: { id: { in: made } } }).catch(() => {});
  await prisma.passenger.deleteMany({ where: { id: { in: [paxId, otherPaxId] } } });
});

describe('support tickets', () => {
  it('a lost item: the driver of that trip hears at once and sees the thread; nobody else does; the staff only when asked', async () => {
    const b = await trip();
    const r = await createTicket({ type: 'PASSENGER', passengerId: paxId }, { kind: 'LOST_ITEM', bookingId: b.id, text: 'Black backpack', itemWhat: 'Black backpack' });
    expect(r.ok).toBe(true);
    const id = (r as { id: string }).id;
    const push = await prisma.notificationOutbox.findFirst({ where: { tag: `support-${id}` } });
    expect(push?.audience).toBe(`DRIVER:${(await prisma.driver.findUniqueOrThrow({ where: { id: drvId } })).userId}`);
    expect((push?.msg as { k: string }).k).toBe('support.lostItem');
    const drv = await threadFor({ type: 'DRIVER', driverId: drvId }, id);
    expect(drv?.item?.what).toBe('Black backpack');
    expect(await threadFor({ type: 'PASSENGER', passengerId: otherPaxId }, id)).toBeNull();
    expect((await staffList('NEW', adminId)).items.map((x) => x.id)).not.toContain(id);
    expect((await staffList('ITEMS', adminId)).items.map((x) => x.id)).toContain(id);
    // The driver answers → the passenger is pushed; then the passenger asks for help → the staff see it as new.
    expect((await postMine({ type: 'DRIVER', driverId: drvId }, id, 'It is with me')).ok).toBe(true);
    expect((await listMine({ type: 'PASSENGER', passengerId: paxId })).find((x) => x.id === id)?.unread).toBe(1);
    expect(await escalate({ type: 'PASSENGER', passengerId: paxId }, id)).toBe(true);
    expect((await staffList('NEW', adminId)).items.map((x) => x.id)).toContain(id);
  });

  it('no lost item more than 48 hours after the trip, and only for one\'s own trip', async () => {
    const old = await trip(49 * 3600_000);
    expect(await createTicket({ type: 'PASSENGER', passengerId: paxId }, { kind: 'LOST_ITEM', bookingId: old.id, text: 'x', itemWhat: 'x' })).toMatchObject({ ok: false, code: 'TOO_LATE' });
    const b = await trip();
    expect(await createTicket({ type: 'PASSENGER', passengerId: otherPaxId }, { kind: 'LOST_ITEM', bookingId: b.id, text: 'x', itemWhat: 'x' })).toMatchObject({ ok: false, code: 'TRIP' });
  });

  it('calls: the passenger may call the driver at once; the driver may call only on a found item he reported', async () => {
    const b = await trip();
    const lost = (await createTicket({ type: 'PASSENGER', passengerId: paxId }, { kind: 'LOST_ITEM', bookingId: b.id, text: 'Phone', itemWhat: 'Phone' })) as { id: string };
    expect((await threadFor({ type: 'PASSENGER', passengerId: paxId }, lost.id))?.call).toBe(drvPhone);
    expect((await threadFor({ type: 'DRIVER', driverId: drvId }, lost.id))?.call).toBeNull(); // the driver does not call the client
    const found = (await createTicket({ type: 'DRIVER', driverId: drvId }, { kind: 'FOUND_ITEM', bookingId: b.id, text: 'Glasses', itemWhat: 'Glasses' })) as { id: string };
    expect((await threadFor({ type: 'DRIVER', driverId: drvId }, found.id))?.call).toBe('+35799111222');
    expect((await threadFor({ type: 'PASSENGER', passengerId: paxId }, found.id))?.call).toBe(drvPhone);
  });

  it('a complaint goes to the staff at once; the other side never sees it; internal notes stay with the staff', async () => {
    const b = await trip();
    const r = await createTicket({ type: 'DRIVER', driverId: drvId }, { kind: 'COMPLAINT_PASSENGER', bookingId: b.id, text: 'Smoked in the car' });
    const id = (r as { id: string }).id;
    expect(await threadFor({ type: 'PASSENGER', passengerId: paxId }, id)).toBeNull();
    expect((await staffList('NEW', adminId)).items.map((x) => x.id)).toContain(id);
    expect(await staffReply(adminId, id, 'Checked the GPS', true)).toBe(true);
    expect(await staffReply(adminId, id, 'Thank you, we will talk to the passenger', false)).toBe(true);
    const drv = await threadFor({ type: 'DRIVER', driverId: drvId }, id);
    expect(drv?.messages.map((m) => m.body)).toEqual(['Smoked in the car', 'Thank you, we will talk to the passenger']);
    const st = await staffThread(id);
    expect(st?.status).toBe('IN_PROGRESS');
    expect(st?.assigneeId).toBe(adminId);
    expect(st?.messages.filter((m) => m.internal)).toHaveLength(1);
  });
});
