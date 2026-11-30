import { apiOk, apiError, Errors } from '@/lib/http';
import { getTrackingBookingId } from '@/lib/tracking';
import { rateLimit } from '@/lib/rate-limit';
import { savePassengerRoute, setRouteConsent } from '@/server/trip-gps';

export const dynamic = 'force-dynamic';

// «Подтверждать маршрут поездки» (2026-11-30). Full tracking session only (never a read-only share link).
// POST { points: [{lat, lng, accuracyM, sampledAt}] } — the passenger's positions during the ride (consent needed);
// PUT { on } — the passenger's answer (kept on the account, asked once).
export async function POST(req: Request) {
  const bookingId = await getTrackingBookingId();
  if (!bookingId) return Errors.unauthorized();
  const rl = await rateLimit('pax-route', bookingId, 30, 60); // app sends every 5 s (more after a lost connection)
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  const b = (await req.json().catch(() => null)) as { points?: unknown } | null;
  const raw = Array.isArray(b?.points) ? (b.points as Record<string, unknown>[]).slice(0, 500) : [];
  const points = raw.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng), accuracyM: Number(p.accuracyM ?? 0) || 0, sampledAt: new Date(String(p.sampledAt)) }))
    .filter((p) => !Number.isNaN(p.sampledAt.getTime()));
  if (!points.length) return Errors.validation({ points: 'points are required.' });
  const r = await savePassengerRoute(bookingId, points);
  if (r === 'not_active') return apiError(409, 'NOT_ACTIVE', 'Only during the ride.');
  if (r === 'no_consent') return apiError(409, 'NO_CONSENT', 'Route confirmation is off.');
  return apiOk({ ok: true });
}

export async function PUT(req: Request) {
  const bookingId = await getTrackingBookingId();
  if (!bookingId) return Errors.unauthorized();
  const b = (await req.json().catch(() => null)) as { on?: unknown } | null;
  if (typeof b?.on !== 'boolean') return Errors.validation({ on: 'on is required.' });
  await setRouteConsent(bookingId, b.on);
  return apiOk({ on: b.on });
}
