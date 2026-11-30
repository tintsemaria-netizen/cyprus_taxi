import { sameAirport } from '@/lib/share';
import { pairStopsFor } from '@/server/pair-route';
import { completedTotalCents } from '@/lib/fare-total';
import { config } from '@/lib/config';
import { lateCancelAfterMin, noShowAfterSec } from '@/lib/late-cancel';
import { bookingLateCancels } from '@/server/late-cancel';
import { noDriverRetryable } from '@/lib/ride-outcome';
import { gpsMeterFor } from '@/server/gps-meter';
import { passengerRatingSummary } from '@/server/trip-close';
import { passengerLocationForDriver } from '@/server/passenger-location';
import { prisma } from '@/lib/db';
import { computeFreshness, poorAccuracy } from '@/lib/freshness';
import { demoEstimate } from '@/lib/places';
import { allowedNext, PASSENGER_CANCELABLE } from '@/lib/status-machine';
import { eligibleDriverWhere } from '@/lib/eligibility-policy';
import { googleConfigured, googleRoute } from '@/server/google';
import { BookingStatus } from '@prisma/client';

// Bounded pickup-ETA cache: recompute the real driver→pickup route at most every ~20s
// (Task 012 §5.2), so per-passenger polling doesn't spam the Routes API. Keyed by
// booking+driver so a rematch (new driver → new origin) never serves the old ETA, with
// size eviction. Exposes source so an approximate fallback is never shown as traffic.
const PICKUP_ETA_TTL_MS = 20000;
const PICKUP_ETA_MAX = 1000;
const pickupEtaCache = new Map<string, { etaMin: number; source: 'traffic' | 'approx'; at: number }>();
async function driverToPickupEta(bookingId: string, driverId: string, from: { lat: number; lng: number }, to: { lat: number; lng: number }): Promise<{ etaMin: number; source: 'traffic' | 'approx' }> {
  const key = `${bookingId}:${driverId}`;
  const cached = pickupEtaCache.get(key);
  if (cached && Date.now() - cached.at < PICKUP_ETA_TTL_MS) return { etaMin: cached.etaMin, source: cached.source };
  let result: { etaMin: number; source: 'traffic' | 'approx' } | null = null;
  if (googleConfigured()) {
    try {
      // Pass departureTime=now so the Routes request is genuinely traffic-aware.
      const r = await googleRoute(from, to, new Date().toISOString());
      if (r) result = { etaMin: r.etaMinutes, source: 'traffic' };
    } catch { /* fall through to approximate */ }
  }
  if (!result) result = { etaMin: demoEstimate(from, to).etaMinutes, source: 'approx' };
  if (pickupEtaCache.size >= PICKUP_ETA_MAX) {
    const oldest = pickupEtaCache.keys().next().value;
    if (oldest) pickupEtaCache.delete(oldest);
  }
  pickupEtaCache.set(key, { ...result, at: Date.now() });
  return result;
}

// ---- Passenger tracking view (scoped, minimal fields) ----
export async function trackingView(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { events: { orderBy: { createdAt: 'asc' } } },
  });
  if (!booking) return null;

  const active = await prisma.assignment.findFirst({ where: { activeBookingId: booking.id } });
  let vehicle = null as null | {
    driverName: string;
    make: string;
    model: string;
    color: string;
    plate: string;
    vClass: string;
    phone: string | null;
    rating: { average: number; count: number } | null;
    /** Photo ids (cache keys) for /api/v1/tracking/photo — null when there is none (2026-11-24). */
    photos: { driver: string | null; car: string | null };
  };
  let location = null as null | {
    lat: number;
    lng: number;
    freshness: string;
    poorAccuracy: boolean;
    sampledAt: string;
  };
  let pickupEta: string | null = null;
  let pickupEtaMin: number | null = null;
  let pickupEtaApprox = false;
  // On the way to the destination (2026-11-27): road minutes from the car to the drop-off (cached like the pickup ETA).
  let dropoffEtaMin: number | null = null;
  // His driver is still finishing another ride nearby (next order, 2026-11-25): told honestly, and the
  // minutes count the rest of that ride.
  const finishingNearby = !!active?.queuedDriverId;
  // …and where he drops that passenger off (operator 2026-11-25): only the point — no address, no name, nothing
  // else about the passenger in the car.
  let finishingAt: { lat: number; lng: number } | null = null;
  if (finishingNearby && active) {
    const cur = await prisma.assignment.findFirst({ where: { activeDriverId: active.driverId }, select: { booking: { select: { dropoffLat: true, dropoffLng: true } } } });
    if (cur) finishingAt = { lat: cur.booking.dropoffLat, lng: cur.booking.dropoffLng };
  }

  if (active) {
    vehicle = {
      driverName: active.driverPublicName,
      make: active.vehicleMake,
      model: active.vehicleModel,
      color: active.vehicleColor,
      plate: active.vehiclePlate,
      vClass: active.vehicleClass,
      phone: active.driverPhone || null,
      rating: await publicDriverRating(active.driverId),
      photos: await (await import('@/server/driver-photos')).passengerPhotos(active.driverId, active.vehiclePlate),
    };
    const loc = await prisma.latestDriverLocation.findUnique({ where: { driverId: active.driverId } });
    if (loc) {
      const freshness = computeFreshness(loc.sampledAt, loc.receivedAt);
      // Do not expose an active precise position once disconnected.
      if (freshness !== 'disconnected') {
        location = {
          lat: loc.lat,
          lng: loc.lng,
          freshness,
          poorAccuracy: poorAccuracy(loc.accuracyM),
          sampledAt: loc.sampledAt.toISOString(),
        };
        // ASSIGNED too: the passenger needs "how many minutes away" right after the driver
        // accepts, not only once the driver taps "on the way" (2026-10-01 audit).
        if (finishingNearby && freshness === 'fresh') {
          const m = await nextRideEta(booking.id, active.driverId, { lat: booking.pickupLat, lng: booking.pickupLng });
          if (m != null) { pickupEta = `≈ ${m} min`; pickupEtaMin = m; }
        } else if ((booking.status === 'EN_ROUTE' || booking.status === 'ASSIGNED') && freshness === 'fresh') {
          // Real driver→pickup road ETA (traffic-aware via Google), not the trip duration.
          const eta = await driverToPickupEta(booking.id, active.driverId, { lat: loc.lat, lng: loc.lng }, { lat: booking.pickupLat, lng: booking.pickupLng });
          pickupEta = `≈ ${eta.etaMin} min${eta.source === 'approx' ? ' (approx)' : ''}`;
          pickupEtaMin = eta.etaMin;
          pickupEtaApprox = eta.source === 'approx';
        } else if (booking.status === 'IN_PROGRESS' && freshness === 'fresh') {
          const dest = booking.stopLat != null && booking.stopLng != null && !booking.stopDepartedAt ? null : { lat: booking.dropoffLat, lng: booking.dropoffLng };
          if (dest) dropoffEtaMin = (await driverToPickupEta(`${booking.id}:drop`, active.driverId, { lat: loc.lat, lng: loc.lng }, dest)).etaMin;
        }
      }
    }
  }

  const routeConsent = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(booking.status)
    ? await (await import('@/server/trip-gps')).routeConsentFor(booking) : null;

  // M3: reveal the start code to the authorized passenger once a driver is assigned
  // (they show it to the driver at pickup); expose waiting state and the final receipt.
  const showCode = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED'].includes(booking.status);
  // A scheduled ride a driver has pre-booked: show WHO is confirmed (no phone until assignment).
  let confirmedDriver: null | { name: string; make: string; model: string; color: string; plate: string; rating: { average: number; count: number } | null } = null;
  if (booking.status === 'REQUESTED') {
    const pa = await prisma.preAssignment.findUnique({ where: { activeBookingId: booking.id }, include: { driver: { select: { publicName: true } } } });
    if (pa) {
      const v = await prisma.vehicle.findUnique({ where: { id: pa.vehicleId }, select: { make: true, model: true, color: true, plate: true } });
      if (v) confirmedDriver = { name: pa.driver.publicName.split(' ')[0], ...v, rating: await publicDriverRating(pa.driverId) };
    }
  }
  const waiting = booking.status === 'ARRIVED' ? await prisma.waitingSession.findUnique({ where: { bookingId: booking.id } }) : null;
  const fareRec = booking.status === 'COMPLETED' ? await prisma.fare.findUnique({ where: { bookingId: booking.id } }) : null;
  // What the passenger pays (2026-11-26, finished-ride receipt): the same total as «My rides» / the e-mail (fare-total.ts).
  const fareCorrection = fareRec ? (await prisma.driverSettlement.findFirst({ where: { bookingId: booking.id }, orderBy: { revision: 'desc' }, select: { reportedFinalCents: true } }))?.reportedFinalCents ?? null : null;
  const completedAt = fareRec ? (await prisma.bookingEvent.findFirst({ where: { bookingId: booking.id, type: 'COMPLETED' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }))?.createdAt.toISOString() ?? null : null;
  // Passenger's own rating of this finished ride (stars), so the finished screen can ask once.
  const myRating = booking.status === 'COMPLETED' ? (await prisma.tripRating.findUnique({ where: { bookingId: booking.id }, select: { stars: true } }))?.stars ?? null : null;

  return {
    ...(await passengerShareView(booking)),
    myRating,
    reference: booking.reference,
    status: booking.status,
    revision: booking.revision,
    scheduledAt: booking.scheduledAt?.toISOString() ?? null,
    startCode: showCode ? booking.startCode ?? null : null,
    waiting: waiting ? { arrivedAt: waiting.arrivedAt.toISOString(), graceSeconds: waiting.graceSeconds, paidRateCentsPerMin: waiting.paidRateCentsPerMin } : null,
    // Late-cancel fee, shown in the cancel window only when it applies (card payment, 2026-11-26): the client counts
    // down to each `at` itself. Empty for cash — i.e. for every ride until card payments exist.
    lateCancel: PASSENGER_CANCELABLE.includes(booking.status)
      ? bookingLateCancels(booking, waiting).map((f) => ({ kind: f.kind, feeCents: f.feeCents, at: f.at.toISOString(),
          afterMin: waiting ? lateCancelAfterMin(waiting.graceSeconds, { afterPaidMin: config.dispatch.lateCancelAfterPaidMin }) : 0,
          beforeMin: config.dispatch.prebookCancelMin }))
      : [],
    receipt: fareRec
      ? { totalCents: completedTotalCents(fareRec, fareCorrection), completedAt, estimateCents: fareRec.estimateCents, waitingCents: fareRec.waitingCents, finalCents: fareRec.finalCents, currency: fareRec.currency, priceType: fareRec.priceType, paymentMethod: fareRec.paymentMethod, paymentStatus: fareRec.paymentStatus }
      : null,
    pickup: { lat: booking.pickupLat, lng: booking.pickupLng, label: booking.pickupLabel },
    stop: stopView(booking),
    dropoff: { lat: booking.dropoffLat, lng: booking.dropoffLng, label: booking.dropoffLabel, postcode: booking.dropoffPostcode ?? null },
    passengerName: booking.passengerName,
    flightNumber: booking.flightNumber,
    arrive: booking.arriveFrom && booking.arriveBy ? { from: booking.arriveFrom.toISOString(), by: booking.arriveBy.toISOString() } : null, // «быть на месте с … до …»
    // «Попутчик» departure hour (2026-11-25): «Подача 13:00–13:15».
    span: !booking.arriveFrom && booking.sharePickupFrom && booking.sharePickupTo ? { from: booking.sharePickupFrom.toISOString(), to: booking.sharePickupTo.toISOString() } : null,
    confirmedDriver,
    vClass: booking.vClass,
    passengerCount: booking.passengerCount,
    luggageCount: booking.luggageCount,
    fareWording: 'Metered fare estimate — settled with the driver',
    vehicle,
    location,
    // «Подтверждать маршрут поездки» (2026-11-30): true = the phone gives a position every ~2 min during the ride.
    routeConsent,
    pickupEta: pickupEta ?? (booking.status === 'EN_ROUTE' || booking.status === 'ASSIGNED' ? 'ETA unavailable' : null),
    pickupEtaMin,
    pickupEtaApprox,
    dropoffEtaMin,
    finishingNearby,
    finishingAt,
    fareCents: booking.fareCents ?? null,
    priceType: booking.priceType ?? null, // price with its ± range on the ride screen (2026-11-26)
    fareMinCents: booking.fareMinCents ?? null,
    canCancel: PASSENGER_CANCELABLE.includes(booking.status),
    // «Искать снова» only right after the search failed (2026-11-20), not on an old order.
    canRetry: noDriverRetryable(booking.status, [...booking.events].reverse().find((e) => e.afterStatus === 'NO_DRIVER')?.createdAt ?? booking.updatedAt),
    timeline: booking.events.map((e) => ({ type: e.type, at: e.createdAt.toISOString(), status: e.afterStatus })),
  };
}

// ---- Ride-share (Task 022) for the passenger: an open proposal and/or the current pair ----
// Only counts of the other party (adults, children, suitcases) — never a name, phone or address.
async function passengerShareView(booking: { id: string; shareOptIn: boolean }) {
  const groups = await prisma.shareGroup.findMany({
    where: { OR: [{ activeHostBookingId: booking.id }, { activeGuestBookingId: booking.id }] },
    include: { host: true, guest: true },
  });
  if (groups.length) await (await import('@/server/no-go')).ensureAirportAreas(); // for sameAirport (meeting point)
  const counts = (b: { passengerCount: number; childCount: number; luggageCount: number }) => ({ adults: b.passengerCount - b.childCount, children: b.childCount, luggage: b.luggageCount });
  type Timing = { arriveAt: string | null; pickupAt: string | null; waitMin: number; approx: boolean; meetLabel: string | null };
  let shareProposal = null as null | ({ groupId: string; mode: string; expiresAt: string; extraMin: number; fullFareCents: number; newFareCents: number; coRider: ReturnType<typeof counts>; options?: { pickupAt: string; arriveAt: string }[] } & Timing);
  let shared = null as null | ({ status: string; discountPct: number; fullFareCents: number; fareCents: number; extraMin: number; coRider: ReturnType<typeof counts> } & Timing);
  for (const g of groups) {
    const isHost = g.hostBookingId === booking.id;
    const me = isHost ? g.host : g.guest;
    const other = isHost ? g.guest : g.host;
    const myAnswer = isHost ? g.hostAnswer : g.guestAnswer;
    // When this passenger arrives (road time with traffic when Google is on), and on a pre-booked
    // pair when the car comes for them and how long that is after the time they booked.
    const arr = (g.arrivals ?? null) as null | { host: number; guest: number; end: number; guestPickup: number; hostPickup?: number };
    const base = g.mode === 'PREBOOK' ? g.startAt : g.createdAt;
    const at = (min: number | undefined) => (base && min != null ? new Date(base.getTime() + min * 60_000) : null);
    const pickup = g.mode === 'PREBOOK' ? (isHost ? at(arr?.hostPickup ?? 0) : at(arr?.guestPickup)) : null; // either may be first (2026-11-30)
    const booked = me.shareOrigScheduledAt ?? me.scheduledAt;
    const timing: Timing = {
      arriveAt: at(isHost ? arr?.host : arr?.guest)?.toISOString() ?? null,
      pickupAt: pickup?.toISOString() ?? null,
      // Signed (2026-11-21): negative = the car comes EARLIER than the time they booked.
      waitMin: pickup && booked ? Math.round((pickup.getTime() - booked.getTime()) / 60_000) : 0,
      approx: !g.roadRouted,
      // A pre-booked pair at one airport (2026-11-30): both meet at the first passenger's pickup point.
      meetLabel: g.mode === 'PREBOOK' && sameAirport(
        { lat: g.host.shareOrigPickupLat ?? g.host.pickupLat, lng: g.host.shareOrigPickupLng ?? g.host.pickupLng },
        { lat: g.guest.shareOrigPickupLat ?? g.guest.pickupLat, lng: g.guest.shareOrigPickupLng ?? g.guest.pickupLng },
      ) ? g.host.pickupLabel : null,
    };
    if (g.status === 'PROPOSED' && !myAnswer && g.expiresAt > new Date()) {
      shareProposal = {
        groupId: g.id, mode: g.mode, expiresAt: g.expiresAt.toISOString(), extraMin: isHost ? g.extraMinHost : g.extraMinGuest,
        fullFareCents: isHost ? g.hostFullCents : g.guestFullCents, newFareCents: isHost ? g.hostCents : g.guestCents, coRider: counts(other), ...timing,
        // Older booking (TZ 2026-11-23): the pickup times it can choose from — its own pickup and arrival.
        ...(Array.isArray(g.variants) ? { options: (g.variants as { startAt: string; guestPickupAt: string; hostArriveAt: string; guestArriveAt: string }[]).map((v) => ({ pickupAt: isHost ? v.startAt : v.guestPickupAt, arriveAt: isHost ? v.hostArriveAt : v.guestArriveAt })) } : {}),
      };
    }
    if (g.status === 'ACCEPTED' || g.status === 'MATCHED') {
      shared = { status: g.status, discountPct: g.discountPct, fullFareCents: isHost ? g.hostFullCents : g.guestFullCents, fareCents: isHost ? g.hostCents : g.guestCents, extraMin: isHost ? g.extraMinHost : g.extraMinGuest, coRider: counts(other), ...timing };
    }
  }
  return { shareOptIn: booking.shareOptIn, shareProposal, shared };
}

// A driver's rating is shown to passengers only once it rests on enough trips to mean something.
export const PUBLIC_RATING_MIN_COUNT = 5;
async function publicDriverRating(driverId: string): Promise<{ average: number; count: number } | null> {
  const d = await prisma.driver.findUnique({ where: { id: driverId }, select: { ratingTotal: true, ratingCount: true } });
  if (!d || d.ratingCount < PUBLIC_RATING_MIN_COUNT) return null;
  return { average: Math.round((d.ratingTotal / d.ratingCount) * 10) / 10, count: d.ratingCount };
}

// ---- Read-only shared trip view ("share my trip") ----
// Strictly a subset of trackingView: driver first name, car + plate, status, ETA, endpoints and
// the live position while the trip is active. NEVER the start code, phones, chat or receipt.
export async function shareView(bookingId: string) {
  const v = await trackingView(bookingId);
  if (!v) return null;
  const live = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(v.status);
  return {
    reference: v.reference,
    status: v.status,
    pickup: { label: v.pickup.label, lat: v.pickup.lat, lng: v.pickup.lng },
    dropoff: { label: v.dropoff.label, lat: v.dropoff.lat, lng: v.dropoff.lng },
    // The car photo, never the driver's (operator 2026-11-24): family see name, car, plate and the car.
    vehicle: v.vehicle ? { driverName: v.vehicle.driverName.split(' ')[0], make: v.vehicle.make, model: v.vehicle.model, color: v.vehicle.color, plate: v.vehicle.plate, carPhoto: live ? v.vehicle.photos.car : null } : null,
    location: live ? v.location : null,
    pickupEta: live ? v.pickupEta : null,
    pickupEtaMin: live ? v.pickupEtaMin : null,
    pickupEtaApprox: live ? v.pickupEtaApprox : false,
    dropoffEtaMin: v.status === 'IN_PROGRESS' ? v.dropoffEtaMin : null,
  };
}

// ---- Driver current-trip view ----
// One intermediate stop (2026-11-15): position + the driver's progress there and its waiting meter.
export function stopView(b: { stopLat: number | null; stopLng: number | null; stopLabel: string | null; stopArrivedAt: Date | null; stopWaitStartedAt: Date | null; stopDepartedAt: Date | null; stopWaitCents: number | null }) {
  if (b.stopLat == null || b.stopLng == null) return null;
  return {
    lat: b.stopLat, lng: b.stopLng, label: b.stopLabel ?? '',
    arrivedAt: b.stopArrivedAt?.toISOString() ?? null,
    waitStartedAt: b.stopWaitStartedAt?.toISOString() ?? null,
    departedAt: b.stopDepartedAt?.toISOString() ?? null,
    waitCents: b.stopWaitCents,
    tariff: 'meter', // priced by meterWaitingCents (€17/h day, €19/h night)
  };
}

// ---- Ride-share (Task 022) for the driver ----
// shareProposal: a co-rider to accept/decline (with "was → now" earnings and the extra minutes).
// coRider: the second passenger's leg in the car (its own arrive/start/complete actions).
async function driverShareView(driverId: string, primaryBookingId: string) {
  const now = new Date();
  const prop = await prisma.shareGroup.findFirst({
    where: { mode: 'LIVE', status: 'PROPOSED', driverId, driverAnswer: null, expiresAt: { gt: now } },
    include: { host: true, guest: true },
  });
  const arr = (prop?.arrivals ?? null) as null | { end: number };
  const label = (st: { kind: string; who: string }) => {
    const b = st.who === 'host' ? prop!.host : prop!.guest;
    return { ...st, label: st.kind === 'pickup' ? b.pickupLabel : b.dropoffLabel, name: st.who === 'host' ? b.passengerName : null };
  };
  const shareProposal = prop ? {
    groupId: prop.id, expiresAt: prop.expiresAt.toISOString(), extraMin: prop.extraMinDriver,
    endAt: arr ? new Date(prop.createdAt.getTime() + arr.end * 60_000).toISOString() : null, approx: !prop.roadRouted,
    stops: (prop.plan as { kind: string; who: string }[]).map(label),
    earningsWasCents: prop.host.fareCents ?? prop.hostFullCents, earningsNowCents: prop.hostCents + prop.guestCents,
    passengers: prop.guest.passengerCount, children: prop.guest.childCount, luggage: prop.guest.luggageCount,
    pickupLabel: prop.guest.pickupLabel, dropoffLabel: prop.guest.dropoffLabel,
    plan: prop.plan as { kind: string; who: string }[],
  } : null;

  const g = await prisma.shareGroup.findFirst({
    where: { status: 'ACCEPTED', driverId, OR: [{ activeHostBookingId: primaryBookingId }, { activeGuestBookingId: primaryBookingId }] },
  });
  let coRider = null as null | Record<string, unknown>;
  let share = null as null | { groupId: string; discountPct: number; totalCents: number; plan: { kind: string; who: string }[]; primaryIsHost: boolean };
  if (g) {
    const otherId = g.hostBookingId === primaryBookingId ? g.guestBookingId : g.hostBookingId;
    const asg = await prisma.assignment.findFirst({ where: { activeBookingId: otherId, driverId }, include: { booking: true } });
    share = { groupId: g.id, discountPct: g.discountPct, totalCents: g.hostCents + g.guestCents, plan: g.plan as { kind: string; who: string }[], primaryIsHost: g.hostBookingId === primaryBookingId };
    if (asg) {
      const o = asg.booking;
      const w = o.status === 'ARRIVED' ? await prisma.waitingSession.findUnique({ where: { bookingId: o.id } }) : null;
      coRider = {
        bookingId: o.id, reference: o.reference, status: o.status, revision: o.revision,
        pickup: { lat: o.pickupLat, lng: o.pickupLng, label: o.pickupLabel },
        dropoff: { lat: o.dropoffLat, lng: o.dropoffLng, label: o.dropoffLabel },
        passengerName: o.passengerName, passengerPhone: o.phone,
        passengerCount: o.passengerCount, childCount: o.childCount, luggageCount: o.luggageCount,
        fareCents: o.fareCents, startCodeRequired: !!o.startCode, flightNumber: o.flightNumber, note: o.note,
        scheduledAt: o.scheduledAt?.toISOString() ?? null,
        waiting: w ? { arrivedAt: w.arrivedAt.toISOString(), graceSeconds: w.graceSeconds, paidRateCentsPerMin: w.paidRateCentsPerMin } : null,
        isHost: g.hostBookingId === o.id,
      };
    }
  }
  // All four stops in trip order, so the live navigation drives to the co-rider's stop when it is next (2026-11-22).
  const pair = g ? await pairStopsFor(driverId, primaryBookingId) : null;
  return { shareProposal, coRider, share, pair };
}

export async function driverCurrentTrip(driverId: string) {
  const active = await prisma.assignment.findFirst({
    where: { activeDriverId: driverId },
    include: { booking: true },
  });
  const driver = await prisma.driver.findUnique({ where: { id: driverId } });
  if (!active) {
    return { onDuty: driver?.onDuty ?? false, available: driver?.available ?? false, trip: null, next: null, shareProposal: null, coRider: null, share: null, pair: null, gpsMeter: null };
  }
  const b = active.booking;
  const waiting = b.status === 'ARRIVED' ? await prisma.waitingSession.findUnique({ where: { bookingId: b.id } }) : null;
  // His next ride, accepted while finishing this one (2026-11-25): shown on the trip screen; it becomes the trip
  // when this one ends.
  const q = await prisma.assignment.findFirst({ where: { queuedDriverId: driverId }, include: { booking: true } });
  const next = q ? {
    bookingId: q.booking.id,
    pickup: { lat: q.booking.pickupLat, lng: q.booking.pickupLng, label: q.booking.pickupLabel },
    dropoff: { lat: q.booking.dropoffLat, lng: q.booking.dropoffLng, label: q.booking.dropoffLabel },
    passengerName: q.booking.passengerName,
    passengerCount: q.booking.passengerCount,
    fareCents: q.booking.fareCents,
    vClass: q.booking.vClass,
    autoAccepted: !!q.reason?.startsWith('auto-accept'),
  } : null;
  return {
    ...(await driverShareView(driverId, b.id)),
    next,
    // GPS taximeter while the passenger is on board (comparison with the car's meter; not charged).
    gpsMeter: b.status === 'IN_PROGRESS' ? await gpsMeterFor(prisma, b.id, driverId).catch(() => null) : null,
    onDuty: driver?.onDuty ?? false,
    available: driver?.available ?? false,
    trip: {
      bookingId: b.id,
      reference: b.reference,
      status: b.status,
      // Accepted by his «Автопринятие заказов» switch, not by a tap (2026-11-28): the app rings and says so.
      autoAccepted: !!active.reason?.startsWith('auto-accept'),
      revision: b.revision,
      pickup: { lat: b.pickupLat, lng: b.pickupLng, label: b.pickupLabel },
      passengerLocation: passengerLocationForDriver(b, new Date(), await prisma.latestDriverLocation.findUnique({ where: { driverId }, select: { lat: true, lng: true } })),
      dropoff: { lat: b.dropoffLat, lng: b.dropoffLng, label: b.dropoffLabel, postcode: b.dropoffPostcode ?? null },
      stop: stopView(b),
      // His own pre-booking whose time came (converted into this trip): the trip screen shows it in violet (2026-11-27).
      prebooked: !!(await prisma.preAssignment.findFirst({ where: { bookingId: b.id, driverId, status: 'CONVERTED' }, select: { id: true } })),
      passengerName: b.passengerName,
      // Drivers' average rating of this passenger (2026-11-15) — shown next to the name.
      passengerRating: b.passengerId ? ((await passengerRatingSummary([b.passengerId])).get(b.passengerId) ?? null) : null,
      passengerPhone: b.phone, // driver may contact passenger
      // How the passenger pays (2026-11-15). Today every ride is paid to the driver in cash (no
      // card option at booking yet); 'CARD' is reserved for when card payment is added.
      payment: 'CASH' as 'CASH' | 'CARD',
      // The passenger switched a start code on (2026-11-16): the driver must ask for it. Never the code itself.
      startCodeRequired: !!b.startCode,
      note: b.note,
      flightNumber: b.flightNumber,
      arrive: b.arriveFrom && b.arriveBy ? { from: b.arriveFrom.toISOString(), by: b.arriveBy.toISOString() } : null, // «быть на месте с … до …»
      passengerCount: b.passengerCount,
      luggageCount: b.luggageCount,
      childCount: b.childCount,
      fareCents: b.fareCents,
      priceType: b.priceType, // the driver's banner shows the new price after a drop-off change (2026-11-27)
      fareMinCents: b.fareMinCents ?? null,
      vClass: b.vClass,
      scheduledAt: b.scheduledAt?.toISOString() ?? null,
      waiting: waiting ? { arrivedAt: waiting.arrivedAt.toISOString(), graceSeconds: waiting.graceSeconds, paidRateCentsPerMin: waiting.paidRateCentsPerMin } : null,
      // From when «Клиент не явился» is allowed (2026-11-27): 3 free + 2 paid minutes after arrival.
      noShowAt: waiting ? new Date(waiting.arrivedAt.getTime() + noShowAfterSec(waiting.graceSeconds, { afterPaidMin: config.dispatch.lateCancelAfterPaidMin }) * 1000).toISOString() : null,
      allowedNext: allowedNext(b.status as BookingStatus, 'DRIVER'),
    },
  };
}

// ---- Dispatch queue ----
export interface QueueFilters {
  status?: BookingStatus;
  vClass?: 'COMFORT' | 'XL';
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function dispatchQueue(f: QueueFilters) {
  const page = Math.max(1, f.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, f.pageSize ?? 25));
  const where: Record<string, unknown> = {};
  if (f.status) where.status = f.status;
  if (f.vClass) where.vClass = f.vClass;
  if (f.q) {
    where.OR = [
      { reference: { contains: f.q, mode: 'insensitive' } },
      { phone: { contains: f.q } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      // Immediate requests (null scheduledAt) first, newest first; then scheduled
      // requests ordered by pickup time ascending. Explicit NULL handling.
      orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { assignments: { where: { activeBookingId: { not: null } }, take: 1 } },
    }),
    prisma.booking.count({ where }),
  ]);
  // Live «нет GPS» mark on a ride in progress (2026-11-30): only while the gap is open.
  const openGaps = await prisma.tripGpsGap.findMany({ where: { endedAt: null, bookingId: { in: rows.map((b) => b.id) } }, select: { bookingId: true, kind: true, startedAt: true } });
  return {
    page,
    pageSize,
    total,
    bookings: rows.map((b) => ({
      id: b.id,
      reference: b.reference,
      status: b.status,
      revision: b.revision,
      vClass: b.vClass,
      passengerCount: b.passengerCount,
      luggageCount: b.luggageCount,
      pickupLabel: b.pickupLabel,
      dropoffLabel: b.dropoffLabel,
      scheduledAt: b.scheduledAt?.toISOString() ?? null,
      arrive: b.arriveFrom && b.arriveBy ? { from: b.arriveFrom.toISOString(), by: b.arriveBy.toISOString() } : null,
      createdAt: b.createdAt.toISOString(),
      assignedDriver: b.assignments[0]?.driverPublicName ?? null,
      dueSoon: b.scheduledAt ? b.scheduledAt.getTime() - Date.now() < 30 * 60 * 1000 : false,
      gpsGap: ((g) => (g ? { kind: g.kind, since: g.startedAt.toISOString() } : null))(openGaps.find((g) => g.bookingId === b.id)),
    })),
  };
}

export async function dispatchDetail(id: string) {
  const b = await prisma.booking.findUnique({
    where: { id },
    include: {
      events: { orderBy: { createdAt: 'asc' } },
      assignments: { orderBy: { assignedAt: 'desc' } },
    },
  });
  if (!b) return null;
  const active = b.assignments.find((a) => a.activeBookingId);
  // Driver GPS gaps on this ride (2026-11-30): a record — kind, from, to (open = still lost).
  const gpsGaps = (await prisma.tripGpsGap.findMany({ where: { bookingId: b.id }, orderBy: { startedAt: 'asc' } }))
    .map((g) => ({ kind: g.kind, from: g.startedAt.toISOString(), to: g.endedAt?.toISOString() ?? null }));
  const noGps = await prisma.fare.findUnique({ where: { bookingId: b.id }, select: { noGpsSec: true, noGpsCapped: true } });
  return {
    id: b.id,
    gpsGaps,
    noGps: noGps?.noGpsSec != null ? { sec: noGps.noGpsSec, capped: noGps.noGpsCapped } : null,
    route: await (await import('@/server/trip-route')).bookingRoute(b.id), // the whole route on the map (2026-11-28)
    reference: b.reference,
    status: b.status,
    revision: b.revision,
    pickup: { lat: b.pickupLat, lng: b.pickupLng, label: b.pickupLabel },
    stop: stopView(b),
    dropoff: { lat: b.dropoffLat, lng: b.dropoffLng, label: b.dropoffLabel, postcode: b.dropoffPostcode ?? null },
    passengerName: b.passengerName,
    phone: b.phone,
    note: b.note,
    vClass: b.vClass,
    passengerCount: b.passengerCount,
    luggageCount: b.luggageCount,
    scheduledAt: b.scheduledAt?.toISOString() ?? null,
    arrive: b.arriveFrom && b.arriveBy ? { from: b.arriveFrom.toISOString(), by: b.arriveBy.toISOString() } : null,
    createdAt: b.createdAt.toISOString(),
    allowedNext: allowedNext(b.status as BookingStatus, 'STAFF'),
    activeAssignment: active
      ? { driverName: active.driverPublicName, plate: active.vehiclePlate, make: active.vehicleMake, model: active.vehicleModel, color: active.vehicleColor }
      : null,
    timeline: b.events.map((e) => ({
      type: e.type,
      at: e.createdAt.toISOString(),
      before: e.beforeStatus,
      after: e.afterStatus,
      actorType: e.actorType,
      reason: e.reason,
    })),
  };
}

// ---- Available drivers for the assignment dialog ----
export async function availableDrivers() {
  const busy = await prisma.assignment.findMany({
    where: { activeDriverId: { not: null } },
    select: { activeDriverId: true },
  });
  const busyIds = new Set(busy.map((b) => b.activeDriverId));
  const drivers = await prisma.driver.findMany({
    where: { active: true, onDuty: true, available: true, ...eligibleDriverWhere },
    include: { user: true, location: true, bindings: { where: { endedAt: null }, include: { vehicle: true } } },
  });
  return drivers
    .filter((d) => d.user.active && !busyIds.has(d.id))
    .map((d) => {
      const binding = d.bindings[0];
      const loc = d.location;
      const freshness = loc ? computeFreshness(loc.sampledAt, loc.receivedAt) : 'disconnected';
      return {
        driverId: d.id,
        name: d.publicName,
        vehicle: binding
          ? { vehicleId: binding.vehicle.id, plate: binding.vehicle.plate, vClass: binding.vehicle.vClass, seats: binding.vehicle.seats, label: `${binding.vehicle.make} ${binding.vehicle.model}` }
          : null,
        gpsFreshness: freshness,
      };
    });
}

// ---- Fleet map (on-duty latest positions) ----
// Passenger-facing "cars nearby" feed. ANONYMIZED: only position + freshness — no
// driver id/name/plate and no booking, so it never reveals driver identity or which
// trip a car is on. On-duty active drivers with a non-disconnected fix only.
// `excludeDriverId`: the driver app's own map leaves the viewer's car out (it is drawn separately).
export async function publicFleet(opts: { excludeDriverId?: string } = {}) {
  const [drivers, busy] = await Promise.all([
    prisma.driver.findMany({ where: { onDuty: true, active: true, ...eligibleDriverWhere, ...(opts.excludeDriverId ? { id: { not: opts.excludeDriverId } } : {}) }, include: { location: true, user: true } }),
    prisma.assignment.findMany({ where: { activeDriverId: { not: null } }, select: { activeDriverId: true } }),
  ]);
  const busyIds = new Set(busy.map((b) => b.activeDriverId));
  const now = new Date();
  const out: { lat: number; lng: number; stale: boolean; state: 'available' | 'busy' }[] = [];
  for (const d of drivers) {
    if (!d.user.active) continue; // validate staff account, not only Driver.active
    const loc = d.location;
    if (!loc) continue;
    const f = computeFreshness(loc.sampledAt, loc.receivedAt, now);
    if (f === 'disconnected') continue; // don't show cars whose fix has gone stale
    // Busy drivers are visible but a different state; available = on-duty, no active trip.
    const state = busyIds.has(d.id) || !d.available ? 'busy' : 'available';
    out.push({ lat: loc.lat, lng: loc.lng, stale: f === 'stale', state });
  }
  return out;
}

export async function fleet() {
  const drivers = await prisma.driver.findMany({
    where: { onDuty: true, active: true },
    include: {
      location: true,
      assignments: { where: { activeDriverId: { not: null } }, take: 1, include: { booking: true } },
      bindings: { where: { endedAt: null }, take: 1, include: { vehicle: { select: { plate: true } } } },
    },
  });
  return drivers
    .map((d) => {
      const loc = d.location;
      if (!loc) return null;
      const freshness = computeFreshness(loc.sampledAt, loc.receivedAt);
      return {
        driverId: d.id,
        name: d.publicName,
        plate: d.bindings[0]?.vehicle.plate ?? null,
        lat: loc.lat,
        lng: loc.lng,
        freshness,
        poorAccuracy: poorAccuracy(loc.accuracyM),
        booking: d.assignments[0]?.booking
          ? { reference: d.assignments[0].booking.reference, status: d.assignments[0].booking.status }
          : null,
      };
    })
    .filter(Boolean);
}

// Minutes until a finishing driver reaches his next client (via his current drop-off), cached 30 s per ride so a
// polling tracking screen does not route on every poll.
const nextEtaCache = new Map<string, { at: number; min: number | null }>();
async function nextRideEta(bookingId: string, driverId: string, pickup: { lat: number; lng: number }): Promise<number | null> {
  const c = nextEtaCache.get(bookingId);
  if (c && Date.now() - c.at < 30_000) return c.min;
  const { reachMinutes } = await import('@/server/dispatch/preassign');
  const m = await reachMinutes(driverId, pickup).catch(() => null);
  const min = m == null ? null : Math.max(1, Math.round(m));
  nextEtaCache.set(bookingId, { at: Date.now(), min });
  if (nextEtaCache.size > 500) nextEtaCache.clear();
  return min;
}
