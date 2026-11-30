import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { fleetPayouts, markPayout } from '@/server/fleet-payouts';
import { driverWindow } from '@/server/driver/window';

export const dynamic = 'force-dynamic';

// A fleet's card payouts for the admin (2026-11-30, operator): the same figures the fleet owner sees. Marking a payout
// as paid (POST) — the superadmin only.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const { id } = await params;
  const f = await prisma.fleet.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!f) return Errors.notFound();
  const u = new URL(req.url);
  const w = driverWindow('custom', u.searchParams.get('from'), u.searchParams.get('to'));
  return apiOk({ ...(await fleetPayouts(f.id, w.from, w.to)), fleet: f, canMark: !!ctx.user.isOwner });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  if (!ctx.user.isOwner) return Errors.forbidden();
  const { id } = await params;
  if (!(await prisma.fleet.findUnique({ where: { id }, select: { id: true } }))) return Errors.notFound();
  let raw: Record<string, unknown>;
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await markPayout(id, ctx.user.id, raw);
  if ('error' in r) return Errors.validation({ [r.error === 'DAYS' ? 'days' : 'amount']: r.error ?? '' });
  await prisma.auditEvent.create({ data: { actorId: ctx.user.id, actorRole: 'ADMIN', action: 'FLEET_PAYOUT_MARK', target: id, detail: `${r.payout.amountCents} ${r.payout.fromDay}..${r.payout.toDay}` } });
  return apiOk(r, 201);
}
