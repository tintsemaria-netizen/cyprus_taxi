import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { staffSearch } from '@/server/staff-search';

export const dynamic = 'force-dynamic';

// Staff search «🔍» (2026-11-29). Admin / dispatcher / fleet owner; each sees only his part.
// A search that finds people is written to the audit log (who searched, how many found — not the text).
export async function GET(req: Request) {
  const ctx = await requireStaff(['ADMIN', 'DISPATCHER', 'FLEET_OWNER']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const role = ctx.user.role as 'ADMIN' | 'DISPATCHER' | 'FLEET_OWNER';
  let fleetId: string | undefined;
  if (role === 'FLEET_OWNER') {
    const f = await prisma.fleet.findUnique({ where: { ownerId: ctx.user.id }, select: { id: true, active: true } });
    if (!f || !f.active) return Errors.forbidden();
    fleetId = f.id;
  }
  const q = new URL(req.url).searchParams.get('q') ?? '';
  const res = await staffSearch(role, q, fleetId, role === 'ADMIN' && ctx.user.isOwner);
  const people = res.groups.filter((g) => g.kind === 'driver' || g.kind === 'passenger' || g.kind === 'application').reduce((a, g) => a + g.hits.length, 0);
  if (people > 0) {
    await prisma.auditEvent.create({ data: { actorId: ctx.user.id, actorRole: role, action: 'STAFF_SEARCH', detail: `people ${people}` } }).catch(() => {});
  }
  return apiOk(res);
}
