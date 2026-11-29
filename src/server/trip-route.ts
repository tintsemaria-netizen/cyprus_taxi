import { prisma } from '@/lib/db';

// The whole route of one ride (2026-11-28, operator) — ONE function for the driver's trip details, the admin's and the
// fleet owner's per-driver trips and the dispatch booking page. [lat, lng].
type Pt = { lat: number; lng: number; label: string };
export interface TripRoute { pickup: Pt; stop: Pt | null; dropoff: Pt; path: [number, number][]; driven: boolean;
  /** Km of the line (2026-11-29, operator): the GPS track actually driven, else the planned road route. */
  km: number }

/** Length of a [lat, lng] line in km (haversine). */
export function lineKm(pts: [number, number][]): number {
  let m = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a1, o1] = pts[i - 1], [a2, o2] = pts[i];
    const r = Math.PI / 180, dA = (a2 - a1) * r, dO = (o2 - o1) * r;
    const h = Math.sin(dA / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin(dO / 2) ** 2;
    m += 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  return Math.round(m / 100) / 10;
}

/** The trip's line: GPS samples of this ride from «Начать поездку» to the end (thinned, poor fixes dropped); without
 *  them the planned road route pickup → stop → drop-off (cached legs). */
export async function tripRoute(driverId: string, bookingId: string,
  b: { pickupLat: number; pickupLng: number; pickupLabel: string; dropoffLat: number; dropoffLng: number; dropoffLabel: string; stopLat: number | null; stopLng: number | null; stopLabel: string | null },
  endedAt: Date | null): Promise<TripRoute> {
  const pickup = { lat: b.pickupLat, lng: b.pickupLng, label: b.pickupLabel };
  const dropoff = { lat: b.dropoffLat, lng: b.dropoffLng, label: b.dropoffLabel };
  const stop = b.stopLat != null && b.stopLng != null ? { lat: b.stopLat, lng: b.stopLng, label: b.stopLabel ?? '' } : null;
  const started = await prisma.bookingEvent.findFirst({ where: { bookingId, type: 'TRIP_STARTED' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } });
  if (started) {
    const pts = await prisma.gpsSample.findMany({
      where: { driverId, bookingId, sampledAt: { gte: started.createdAt, ...(endedAt ? { lte: endedAt } : {}) }, accuracyM: { lte: 60 } },
      orderBy: { sampledAt: 'asc' }, select: { lat: true, lng: true }, take: 20_000,
    });
    if (pts.length >= 2) {
      const k = Math.ceil(pts.length / 400);
      const path = pts.filter((_, i) => i % k === 0 || i === pts.length - 1).map((p) => [p.lat, p.lng] as [number, number]);
      return { pickup, stop, dropoff, path, driven: true, km: lineKm(pts.map((p) => [p.lat, p.lng] as [number, number])) };
    }
  }
  const { leg } = await import('@/server/share-detail');
  const pointsInOrder = [pickup, ...(stop ? [stop] : []), dropoff];
  const legs = await Promise.all(pointsInOrder.slice(0, -1).map((p, i) => leg(p, pointsInOrder[i + 1], null)));
  const path = legs.flatMap((l, i) => (i ? l.path.slice(1) : l.path));
  return { pickup, stop, dropoff, path, driven: false, km: lineKm(path) };
}

/** The route of a booking for staff: the GPS track of the driver who drove it (latest assignment), else the plan. */
export async function bookingRoute(bookingId: string): Promise<TripRoute | null> {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, select: { pickupLat: true, pickupLng: true, pickupLabel: true, dropoffLat: true, dropoffLng: true, dropoffLabel: true, stopLat: true, stopLng: true, stopLabel: true } });
  if (!b) return null;
  const a = await prisma.assignment.findFirst({ where: { bookingId }, orderBy: { assignedAt: 'desc' }, select: { driverId: true, endedAt: true } });
  return tripRoute(a?.driverId ?? '', bookingId, b, a?.endedAt ?? null);
}
