import { prisma } from '@/lib/db';
import { tripRoute, type TripRoute } from '@/server/trip-route';
import { resolveFinal } from './earnings';
import { currentSettlement, settlementHistory } from './settlement';

// Driver trip history (Task 017 §4). Scoped strictly to the signed-in driver's OWN assignments.
// A driver reassigned away before pickup sees the trip only as RELEASED — never the later passenger
// movements, chat, or the final driver earnings that another driver produced. Passenger phone is
// NEVER exposed in history lists.

export interface TripCard {
  bookingId: string;
  reference: string;
  at: string; // the driver's assignment time (anchor)
  pickupLabel: string;
  dropoffLabel: string;
  vClass: string;
  passengerCount: number;
  driverStatus: 'COMPLETED' | 'IN_PROGRESS' | 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'RELEASED';
  fare: { label: 'Final' | 'Estimate' | 'Pending' | '—'; cents: number | null; currency: string };
  payment: 'received' | 'pending' | null;
  /** The car this trip was driven in (2026-11-29, operator): he may have changed cars. */
  car: { plate: string; label: string };
  /** Why a RELEASED trip ended for him (2026-11-29, operator: «Отказ: canceled» was a raw code and said «refusal»
   *  even when the passenger cancelled) — the same split as the analytics (driver re-match = his own refusal). */
  endKind?: 'PASSENGER' | 'NO_SHOW' | 'DRIVER' | 'SYSTEM' | null;
}

/** Driver's own refusals among these bookings: a REMATCH event by this driver. */
async function driverRefusals(driverId: string, bookingIds: string[]): Promise<Set<string>> {
  if (!bookingIds.length) return new Set();
  const ev = await prisma.bookingEvent.findMany({ where: { bookingId: { in: bookingIds }, type: 'REMATCH', actorType: 'DRIVER', actorId: driverId }, select: { bookingId: true } });
  return new Set(ev.map((e) => e.bookingId));
}
function endKindOf(ds: TripCard['driverStatus'], reason: string | null, bookingStatus: string, byDriver: boolean): TripCard['endKind'] {
  if (ds !== 'RELEASED') return null;
  if (reason === 'no-show') return 'NO_SHOW';
  if (byDriver) return 'DRIVER';
  if (reason === 'canceled' || bookingStatus === 'CANCELED') return 'PASSENGER';
  return 'SYSTEM';
}

function driverStatus(reason: string | null, endedAt: Date | null, bookingStatus: string): TripCard['driverStatus'] {
  if (!endedAt) {
    if (bookingStatus === 'IN_PROGRESS') return 'IN_PROGRESS';
    if (['ASSIGNED', 'EN_ROUTE', 'ARRIVED'].includes(bookingStatus)) return bookingStatus as TripCard['driverStatus'];
    return 'ASSIGNED';
  }
  if (reason === 'completed') return 'COMPLETED';
  return 'RELEASED';
}

export async function listDriverTrips(driverId: string, opts: { from?: Date; to?: Date; limit?: number; cursor?: string }): Promise<{ items: TripCard[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const where = { driverId, ...(opts.from && opts.to ? { assignedAt: { gte: opts.from, lt: opts.to } } : {}) };
  const rows = await prisma.assignment.findMany({
    where,
    orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select: {
      id: true, assignedAt: true, endedAt: true, reason: true, bookingId: true, vehiclePlate: true, vehicleMake: true, vehicleModel: true,
      booking: { select: { reference: true, status: true, pickupLabel: true, dropoffLabel: true, pickupLat: true, pickupLng: true, dropoffLat: true, dropoffLng: true, stopLat: true, stopLng: true, stopLabel: true, vClass: true, passengerCount: true, fareCents: true, fare: { select: { priceType: true, estimateCents: true, waitingCents: true, finalCents: true, currency: true, paymentStatus: true } } } },
    },
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const settle = await settlementsFor(page.filter((r) => r.reason === 'completed').map((r) => r.bookingId));
  const refused = await driverRefusals(driverId, page.filter((r) => r.endedAt && r.reason !== 'completed').map((r) => r.bookingId));

  const items: TripCard[] = page.map((r) => {
    const ds = driverStatus(r.reason, r.endedAt, r.booking.status);
    let fare: TripCard['fare'] = { label: '—', cents: null, currency: r.booking.fare?.currency ?? 'EUR' };
    let payment: TripCard['payment'] = null;
    if (ds === 'COMPLETED') {
      const rf = resolveFinal(r.booking.fare, settle.get(r.bookingId) ?? null);
      if (rf.finalCents != null) { fare = { label: 'Final', cents: rf.finalCents, currency: rf.currency }; payment = rf.collected ? 'received' : 'pending'; }
      else fare = { label: 'Pending', cents: null, currency: rf.currency };
    } else if (['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(ds)) {
      fare = { label: 'Estimate', cents: r.booking.fareCents ?? null, currency: r.booking.fare?.currency ?? 'EUR' };
    }
    return {
      car: { plate: r.vehiclePlate, label: `${r.vehicleMake} ${r.vehicleModel}` },
      bookingId: r.bookingId, reference: r.booking.reference, at: r.assignedAt.toISOString(),
      pickupLabel: r.booking.pickupLabel, dropoffLabel: r.booking.dropoffLabel,
      vClass: r.booking.vClass, passengerCount: r.booking.passengerCount, driverStatus: ds, fare, payment,
      endKind: endKindOf(ds, r.reason, r.booking.status, refused.has(r.bookingId)),
    };
  });
  return { items, nextCursor: hasMore ? page[page.length - 1].id : null };
}

async function settlementsFor(bookingIds: string[]) {
  const m = new Map<string, { reportedFinalCents: number; currency: string; paymentReceived: boolean }>();
  if (!bookingIds.length) return m;
  const rows = await prisma.driverSettlement.findMany({ where: { bookingId: { in: bookingIds } }, orderBy: { revision: 'asc' }, select: { bookingId: true, reportedFinalCents: true, currency: true, paymentReceived: true } });
  for (const r of rows) m.set(r.bookingId, r);
  return m;
}

export interface TripDetail extends TripCard {
  /** startedAt = «Начать поездку», finishedAt = «Завершить» (2026-11-29, operator: start, time on the way, end). */
  timestamps: { assignedAt: string; endedAt: string | null; startedAt: string | null; finishedAt: string | null };
  fareBreakdown: unknown | null;
  releaseReason: string | null;
  stopLabel: string | null;
  /** Waiting on this trip (2026-11-29, operator): at the pickup (arrival → start/cancel) and at the stop
   *  (arrival → leaving); paid amounts when any. Null when there was none. */
  waiting: { pickupSec: number | null; pickupPaidCents: number; stopSec: number | null; stopPaidCents: number } | null;
  settlement: { current: unknown | null; history: unknown[] } | null;
  canResume: boolean;
  canSettle: boolean;
  /** The whole route on a map (2026-11-28, operator): the points, and the line — the GPS track actually driven with the
   *  passenger when there is one, otherwise the planned road route through the stop. [lat, lng]. */
  route: TripRoute;
}

export async function driverTripDetail(driverId: string, bookingId: string): Promise<TripDetail | null> {
  // Authorize by the driver's OWN assignment (most recent for this booking).
  const asg = await prisma.assignment.findFirst({
    where: { driverId, bookingId }, orderBy: { assignedAt: 'desc' },
    select: { id: true, assignedAt: true, endedAt: true, reason: true, vehiclePlate: true, vehicleMake: true, vehicleModel: true, booking: { select: { reference: true, status: true, pickupLabel: true, dropoffLabel: true, pickupLat: true, pickupLng: true, dropoffLat: true, dropoffLng: true, stopLat: true, stopLng: true, stopLabel: true, vClass: true, passengerCount: true, fareCents: true, fareBreakdown: true, fare: { select: { priceType: true, estimateCents: true, waitingCents: true, finalCents: true, currency: true, paymentStatus: true } } } } },
  });
  if (!asg) return null;
  const ds = driverStatus(asg.reason, asg.endedAt, asg.booking.status);
  const completed = ds === 'COMPLETED';
  const active = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(ds);

  let fare: TripCard['fare'] = { label: '—', cents: null, currency: asg.booking.fare?.currency ?? 'EUR' };
  let payment: TripCard['payment'] = null;
  const settle = completed ? await currentSettlement(bookingId) : null;
  if (completed) {
    const rf = resolveFinal(asg.booking.fare, settle ? { reportedFinalCents: settle.reportedFinalCents, currency: settle.currency, paymentReceived: settle.paymentReceived } : null);
    if (rf.finalCents != null) { fare = { label: 'Final', cents: rf.finalCents, currency: rf.currency }; payment = rf.collected ? 'received' : 'pending'; }
    else fare = { label: 'Pending', cents: null, currency: rf.currency };
  } else if (active) {
    fare = { label: 'Estimate', cents: asg.booking.fareCents ?? null, currency: asg.booking.fare?.currency ?? 'EUR' };
  }

  // Upfront prices are fixed and cannot be settled by the driver.
  const canSettle = false; // operator 2026-11-24: the amount is fixed at «Завершить»; nothing can be changed afterwards

  return {
    route: await tripRoute(driverId, bookingId, asg.booking, asg.endedAt),
    car: { plate: asg.vehiclePlate, label: `${asg.vehicleMake} ${asg.vehicleModel}` },
    bookingId, reference: asg.booking.reference, at: asg.assignedAt.toISOString(),
    pickupLabel: asg.booking.pickupLabel, dropoffLabel: asg.booking.dropoffLabel,
    vClass: asg.booking.vClass, passengerCount: asg.booking.passengerCount, driverStatus: ds, fare, payment,
    endKind: endKindOf(ds, asg.reason, asg.booking.status, (await driverRefusals(driverId, ds === 'RELEASED' ? [bookingId] : [])).has(bookingId)),
    stopLabel: asg.booking.stopLabel ?? null,
    waiting: await tripWaiting(bookingId, asg.endedAt),
    timestamps: {
      assignedAt: asg.assignedAt.toISOString(), endedAt: asg.endedAt?.toISOString() ?? null,
      startedAt: (await prisma.bookingEvent.findFirst({ where: { bookingId, type: 'TRIP_STARTED' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }))?.createdAt.toISOString() ?? null,
      finishedAt: completed ? (await prisma.bookingEvent.findFirst({ where: { bookingId, type: 'COMPLETED' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }))?.createdAt.toISOString() ?? asg.endedAt?.toISOString() ?? null : null,
    },
    fareBreakdown: completed && asg.booking.fareBreakdown ? safeParse(asg.booking.fareBreakdown) : null,
    releaseReason: ds === 'RELEASED' ? (asg.reason ?? null) : null,
    settlement: completed ? { current: settle, history: await settlementHistory(bookingId) } : null,
    canResume: active,
    canSettle,
  };
}

function safeParse(s: string): unknown { try { return JSON.parse(s); } catch { return null; } }

/** Waiting time of one trip (2026-11-29): the pickup wait (arrival → «Начать поездку» or the end) and the stop
 *  (arrival → leaving), with what was paid for it. */
async function tripWaiting(bookingId: string, endedAt: Date | null): Promise<TripDetail['waiting']> {
  const [w, b] = await Promise.all([
    prisma.waitingSession.findUnique({ where: { bookingId }, select: { arrivedAt: true, endedAt: true, accruedCents: true } }),
    prisma.booking.findUnique({ where: { id: bookingId }, select: { stopArrivedAt: true, stopDepartedAt: true, stopWaitCents: true } }),
  ]);
  const sec = (a: Date, z: Date | null | undefined) => (z ? Math.max(0, Math.round((z.getTime() - a.getTime()) / 1000)) : null);
  const pickupSec = w ? sec(w.arrivedAt, w.endedAt ?? endedAt) : null;
  const stopSec = b?.stopArrivedAt ? sec(b.stopArrivedAt, b.stopDepartedAt ?? endedAt) : null;
  if (pickupSec == null && stopSec == null) return null;
  return { pickupSec, pickupPaidCents: w?.accruedCents ?? 0, stopSec, stopPaidCents: b?.stopWaitCents ?? 0 };
}
