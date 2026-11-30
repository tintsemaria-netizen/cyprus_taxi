// Driver GPS lost during a trip (operator 2026-11-30).
//
//  • Before the pickup nothing happens automatically: the passenger sees «нет связи» and decides (write / cancel).
//  • On the trip (IN_PROGRESS), 10 s without a fresh driver position opens a gap record:
//      OFF    — the driver app is alive (heartbeat) but the phone's location is off / refused;
//      SILENT — no contact with the phone at all (switched off, airplane mode, no internet, app closed).
//    The driver gets one push per gap; the admin sees a live «нет GPS» mark only while the gap is open. Afterwards
//    the gap stays only as a record on the ride and in the driver's reliability figures — never a sanction by itself.
//  • During the ride the passenger's phone gives one position every ~2 minutes (unless switched off in the account);
//    it fills the driver's gaps for the route and the meter check.
//  • At «Завершить» a meter ride with a driver gap that nobody's GPS covers (≥ 60 s in total) is priced at the top
//    of the estimate range — without waiting — instead of the typed amount. Fixed prices never change.
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { enqueueDriver } from '@/server/push';

type Db = Prisma.TransactionClient | typeof prisma;

/** A position or heartbeat older than this counts as lost (operator: 10 s). */
export const GPS_GAP_AFTER_MS = 10_000;
/** Uncovered time (no driver and no passenger point) that makes a meter ride «without route data». */
export const NO_GPS_PRICE_AFTER_SEC = 60;
/** A driver point covers this long around it (the app sends every 5 s). */
const DRIVER_POINT_SEC = 15;
/** The passenger's phone gives one point every ~2 minutes (operator 2026-11-30: as little as needed), so a
 *  passenger point covers this long. */
export const PASSENGER_EVERY_SEC = 120;
const PASSENGER_POINT_SEC = PASSENGER_EVERY_SEC + 30;
/** Passenger route points are kept this long after the ride; without any driver gap they go after a day. */
const PAX_KEEP_DAYS = 90;

export type GpsState = 'ok' | 'off' | 'nofix';
export type GapKind = 'OFF' | 'SILENT';

/** Driver app heartbeat (every 5 s on a trip, with or without a fix). */
export async function recordPulse(driverId: string, gpsState: GpsState, now = new Date()): Promise<void> {
  await prisma.driverAppPulse.upsert({ where: { driverId }, create: { driverId, at: now, gpsState }, update: { at: now, gpsState } });
}

/** What is wrong with the driver's GPS right now, or null when it is fine. */
export function gapKindNow(now: number, lastFixAt: number | null, pulse: { at: number; gpsState: string } | null): GapKind | null {
  if (lastFixAt != null && now - lastFixAt <= GPS_GAP_AFTER_MS) return null;
  if (pulse && now - pulse.at <= GPS_GAP_AFTER_MS) return pulse.gpsState === 'off' ? 'OFF' : null; // alive, no fix (tunnel): no alarm
  return 'SILENT';
}

/** Worker, every tick: open / switch / close the gap records of the rides in progress. */
export async function guardTripsGps(now = new Date()): Promise<void> {
  const trips = await prisma.assignment.findMany({
    where: { activeBookingId: { not: null }, booking: { status: 'IN_PROGRESS' } },
    select: { driverId: true, activeBookingId: true, booking: { select: { reference: true } } },
  });
  const started = trips.length ? await prisma.bookingEvent.findMany({ where: { bookingId: { in: trips.map((t) => t.activeBookingId!) }, type: 'TRIP_STARTED' }, select: { bookingId: true, createdAt: true } }) : [];
  for (const t of trips) {
    const bookingId = t.activeBookingId!;
    const startedAt = started.filter((e) => e.bookingId === bookingId).map((e) => e.createdAt.getTime()).sort((a, b) => b - a)[0];
    if (startedAt == null || now.getTime() - startedAt < GPS_GAP_AFTER_MS) continue; // give the trip its first 10 s
    const [loc, pulse, open] = await Promise.all([
      prisma.latestDriverLocation.findUnique({ where: { driverId: t.driverId }, select: { receivedAt: true } }),
      prisma.driverAppPulse.findUnique({ where: { driverId: t.driverId } }),
      prisma.tripGpsGap.findFirst({ where: { bookingId, endedAt: null } }),
    ]);
    const kind = gapKindNow(now.getTime(), loc ? loc.receivedAt.getTime() : null, pulse ? { at: pulse.at.getTime(), gpsState: pulse.gpsState } : null);
    if (open && open.kind === kind) continue;
    if (open) await prisma.tripGpsGap.update({ where: { id: open.id }, data: { endedAt: now } });
    if (!kind) continue;
    // The gap began when the last sign of life was seen (≥ 10 s ago), not when the worker noticed it.
    const lastSeen = Math.max(loc?.receivedAt.getTime() ?? 0, kind === 'SILENT' ? pulse?.at.getTime() ?? 0 : 0, startedAt);
    await prisma.$transaction(async (tx) => {
      const g = await tx.tripGpsGap.create({ data: { bookingId, driverId: t.driverId, kind, startedAt: open ? now : new Date(Math.min(lastSeen, now.getTime())) } });
      // One push per gap, in the driver's language (public/sw.js MSG_TEXT).
      await enqueueDriver(tx, t.driverId, kind === 'OFF' ? 'Location is off' : 'No contact with your phone',
        kind === 'OFF' ? 'Turn location back on — the passenger and the office cannot see the ride.' : 'You have a ride in progress. Turn on the internet and location.',
        { tag: `gps-${bookingId}`, dedupeKey: `gps-${g.id}`, msg: { k: kind === 'OFF' ? 'drv.gpsOff' : 'drv.gpsSilent', p: { ref: t.booking.reference } } });
    });
  }
  // A ride that ended (completed, cancelled, released) closes its gaps.
  await prisma.$executeRaw`
    UPDATE "TripGpsGap" g SET "endedAt" = ${now}
    WHERE g."endedAt" IS NULL AND NOT EXISTS (SELECT 1 FROM "Booking" b WHERE b.id = g."bookingId" AND b.status = 'IN_PROGRESS')`;
}

/**
 * Seconds of the ride [from, to] with no position from the driver nor from the passenger. Points closer than
 * POINT_SPACING_SEC are a covered stretch; a longer pause counts beyond that spacing.
 */
export async function uncoveredSeconds(db: Db, bookingId: string, driverId: string, from: Date, to: Date): Promise<number> {
  const [d, p] = await Promise.all([
    db.gpsSample.findMany({ where: { driverId, sampledAt: { gte: from, lte: to } }, select: { sampledAt: true }, orderBy: { sampledAt: 'asc' } }),
    db.passengerGpsSample.findMany({ where: { bookingId, sampledAt: { gte: from, lte: to } }, select: { sampledAt: true }, orderBy: { sampledAt: 'asc' } }),
  ]);
  const pts = [
    { t: from.getTime(), c: DRIVER_POINT_SEC }, { t: to.getTime(), c: DRIVER_POINT_SEC },
    ...d.map((x) => ({ t: x.sampledAt.getTime(), c: DRIVER_POINT_SEC })),
    ...p.map((x) => ({ t: x.sampledAt.getTime(), c: PASSENGER_POINT_SEC })),
  ].sort((a, b) => a.t - b.t);
  let gap = 0;
  for (let i = 1; i < pts.length; i++) gap += Math.max(0, (pts[i].t - pts[i - 1].t) / 1000 - Math.max(pts[i].c, pts[i - 1].c));
  return Math.round(gap);
}

/** At «Завершить»: the ride's uncovered time and whether the driver caused a gap (OFF / SILENT record). */
export async function noGpsVerdict(db: Db, bookingId: string, driverId: string, now = new Date()): Promise<{ uncoveredSec: number; driverGap: boolean; capped: boolean }> {
  const started = await db.bookingEvent.findFirst({ where: { bookingId, type: 'TRIP_STARTED' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
  if (!started) return { uncoveredSec: 0, driverGap: false, capped: false };
  const [uncoveredSec, gaps] = await Promise.all([
    uncoveredSeconds(db, bookingId, driverId, started.createdAt, now),
    db.tripGpsGap.count({ where: { bookingId, driverId } }),
  ]);
  return { uncoveredSec, driverGap: gaps > 0, capped: gaps > 0 && uncoveredSec >= NO_GPS_PRICE_AFTER_SEC };
}

/** Passenger route points (only with consent, only while the ride is in progress). */
export async function savePassengerRoute(bookingId: string, points: { lat: number; lng: number; accuracyM: number; sampledAt: Date }[], now = new Date()): Promise<'ok' | 'not_active' | 'no_consent'> {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, select: { status: true, routeConsent: true, passengerId: true } });
  if (!b || b.status !== 'IN_PROGRESS') return 'not_active';
  if (!(await routeConsentFor(b))) return 'no_consent';
  // At most one point per ~2 minutes is kept, whatever the phone sends (as little as needed).
  const last = await prisma.passengerGpsSample.findFirst({ where: { bookingId }, orderBy: { sampledAt: 'desc' }, select: { sampledAt: true } });
  let keepAfter = last ? last.sampledAt.getTime() + (PASSENGER_EVERY_SEC - 20) * 1000 : 0;
  const ok = [...points].sort((a, b) => a.sampledAt.getTime() - b.sampledAt.getTime()).filter((x) => {
    if (x.sampledAt.getTime() < keepAfter) return false;
    keepAfter = x.sampledAt.getTime() + (PASSENGER_EVERY_SEC - 20) * 1000;
    return true;
  }).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng) && Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180
    && x.sampledAt.getTime() <= now.getTime() + 60_000 && x.sampledAt.getTime() >= now.getTime() - 6 * 3600_000);
  if (ok.length) await prisma.passengerGpsSample.createMany({ data: ok.map((x) => ({ bookingId, lat: x.lat, lng: x.lng, accuracyM: Math.min(Math.max(0, x.accuracyM), 100_000), sampledAt: x.sampledAt })), skipDuplicates: true });
  return 'ok';
}

/** Maintenance: passenger points of rides without a driver gap go a day after the ride; all go after PAX_KEEP_DAYS. */
export async function purgePassengerRoutes(now = new Date()): Promise<number> {
  const old = await prisma.passengerGpsSample.deleteMany({ where: { receivedAt: { lt: new Date(now.getTime() - PAX_KEEP_DAYS * 86400_000) } } });
  const day = new Date(now.getTime() - 86400_000);
  const quiet = await prisma.$executeRaw`
    DELETE FROM "PassengerGpsSample" s
    WHERE s."receivedAt" < ${day}
      AND NOT EXISTS (SELECT 1 FROM "TripGpsGap" g WHERE g."bookingId" = s."bookingId")`;
  await prisma.driverAppPulse.deleteMany({ where: { at: { lt: day } } });
  return old.count + quiet;
}

/** «Подтверждать маршрут поездки»: on unless the passenger switched it off in the account (operator 2026-11-30: no
 *  question — the app already has the phone's location permission; the privacy notice says it). */
export async function routeConsentFor(b: { routeConsent: boolean | null; passengerId: string | null }, db: Db = prisma): Promise<boolean> {
  if (!b.passengerId) return b.routeConsent !== false;
  const p = await db.passenger.findUnique({ where: { id: b.passengerId }, select: { routeConsent: true } });
  return (p?.routeConsent ?? b.routeConsent) !== false;
}

/** The passenger's answer: kept on the account (asked once) and on this ride. */
export async function setRouteConsent(bookingId: string, on: boolean): Promise<void> {
  const b = await prisma.booking.update({ where: { id: bookingId }, data: { routeConsent: on }, select: { passengerId: true } });
  if (b.passengerId) await prisma.passenger.update({ where: { id: b.passengerId }, data: { routeConsent: on } });
}
