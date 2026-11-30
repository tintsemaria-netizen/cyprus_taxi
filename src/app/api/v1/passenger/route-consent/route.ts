import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { getPassenger } from '@/server/passenger';

export const dynamic = 'force-dynamic';

// «Подтверждать маршрут поездки» in the account (2026-11-30): null = not asked yet.
export async function GET() {
  const p = await getPassenger();
  if (!p) return Errors.unauthorized();
  const r = await prisma.passenger.findUnique({ where: { id: p.id }, select: { routeConsent: true } });
  return apiOk({ on: r?.routeConsent ?? null });
}

export async function PATCH(req: Request) {
  const p = await getPassenger();
  if (!p) return Errors.unauthorized();
  const b = (await req.json().catch(() => null)) as { on?: unknown } | null;
  if (typeof b?.on !== 'boolean') return Errors.validation({ on: 'on is required.' });
  await prisma.passenger.update({ where: { id: p.id }, data: { routeConsent: b.on } });
  return apiOk({ on: b.on });
}
