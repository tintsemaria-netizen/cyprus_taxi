import { apiOk, apiError, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { rateLimit } from '@/lib/rate-limit';
import { reorderPrebookPair, firstPickupOf } from '@/server/share';

export const dynamic = 'force-dynamic';

type K = 'Hp' | 'Hd' | 'Gp' | 'Gd';

// The driver's arrows on a pre-booked pair's stops (operator 2026-11-30 / 12-01): swap the two pickups or the two
// drop-offs — before the trip or during it — with the same checks as the automatic re-plan (each passenger in their
// window, drop-off not later than the setting allows).
export async function POST(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const rl = await rateLimit('pair-order', ctx.driver.id, 10, 60); // each try may road-route
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  let raw: { bookingId?: unknown; swap?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const bookingId = typeof raw.bookingId === 'string' ? raw.bookingId : '';
  const what = raw.swap === 'dropoffs' ? 'dropoffs' : 'pickups';
  const g = await prisma.shareGroup.findFirst({ where: { mode: 'PREBOOK', status: { in: ['MATCHED', 'ACCEPTED'] }, OR: [{ activeHostBookingId: bookingId }, { activeGuestBookingId: bookingId }, { hostBookingId: bookingId }, { guestBookingId: bookingId }] }, select: { hostBookingId: true, driverId: true, plan: true } });
  if (!g) return apiError(404, 'NO_PAIR', 'Not a pre-booked pair.');
  // His pair: committed to him (before the conversion) or assigned to him.
  const mine = g.driverId === ctx.driver.id || !!(await prisma.preAssignment.findFirst({ where: { activeBookingId: g.hostBookingId, driverId: ctx.driver.id, status: 'COMMITTED' }, select: { id: true } }));
  if (!mine) return Errors.forbidden();
  const cur = ((g.plan as { kind: string; who: string }[]) ?? []).map((s) => `${s.who === 'host' ? 'H' : 'G'}${s.kind === 'pickup' ? 'p' : 'd'}` as K);
  const idx = cur.map((k, i) => [k, i] as const).filter(([k]) => k.endsWith(what === 'pickups' ? 'p' : 'd')).map(([, i]) => i);
  if (idx.length !== 2) return apiError(409, 'NO_FIT', 'Nothing to swap.');
  const order = [...cur]; [order[idx[0]], order[idx[1]]] = [order[idx[1]], order[idx[0]]];
  const loc = await prisma.latestDriverLocation.findUnique({ where: { driverId: ctx.driver.id } });
  const fresh = loc && Date.now() - loc.receivedAt.getTime() < 3 * 60_000;
  const car = fresh ? { lat: loc.lat, lng: loc.lng } : await firstPickupOf(g.hostBookingId);
  if (!car) return apiError(404, 'NO_PAIR', 'Not a pre-booked pair.');
  const r = await reorderPrebookPair(g.hostBookingId, order, car, new Date());
  if (!r.ok) return apiError(409, r.code, r.code === 'NO_FIT' ? 'That order does not fit both passengers\' times.' : 'This stop is already done.');
  return apiOk({ changed: r.changed });
}
