import { apiOk, apiError, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { rateLimit } from '@/lib/rate-limit';
import { replanPrebookPair, firstPickupOf } from '@/server/share';

export const dynamic = 'force-dynamic';

// «⇅ Поменять местами» (2026-11-30, operator): the driver of a pre-booked pair picks the other passenger up first,
// with the same checks as the automatic re-plan (each in their window, drop-off not later than allowed).
export async function POST(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const rl = await rateLimit('pair-order', ctx.driver.id, 10, 60); // each try may road-route
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  let raw: { bookingId?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const bookingId = typeof raw.bookingId === 'string' ? raw.bookingId : '';
  const g = await prisma.shareGroup.findFirst({ where: { mode: 'PREBOOK', status: { in: ['MATCHED', 'ACCEPTED'] }, OR: [{ activeHostBookingId: bookingId }, { activeGuestBookingId: bookingId }] }, select: { hostBookingId: true, driverId: true } });
  if (!g) return apiError(404, 'NO_PAIR', 'Not a pre-booked pair.');
  // His pair: committed to him (before the conversion) or assigned to him.
  const mine = g.driverId === ctx.driver.id || !!(await prisma.preAssignment.findFirst({ where: { activeBookingId: g.hostBookingId, driverId: ctx.driver.id, status: 'COMMITTED' }, select: { id: true } }));
  if (!mine) return Errors.forbidden();
  const loc = await prisma.latestDriverLocation.findUnique({ where: { driverId: ctx.driver.id } });
  const fresh = loc && Date.now() - loc.receivedAt.getTime() < 3 * 60_000;
  const car = fresh ? { lat: loc.lat, lng: loc.lng } : await firstPickupOf(g.hostBookingId);
  if (!car) return apiError(404, 'NO_PAIR', 'Not a pre-booked pair.');
  const r = await replanPrebookPair(g.hostBookingId, car, new Date(), { swap: true, by: 'driver' });
  if (!r.ok) return apiError(409, r.code, r.code === 'NO_FIT' ? 'The other order does not fit both passengers\' times.' : 'The order cannot be changed now.');
  return apiOk({ startAt: r.startAt.toISOString() });
}
