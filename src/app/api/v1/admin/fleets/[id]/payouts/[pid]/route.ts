import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { voidPayout } from '@/server/fleet-payouts';

export const dynamic = 'force-dynamic';

// Cancel a payout marked by mistake (2026-11-30) — the superadmin only; kept, shown as cancelled in the log.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  if (!ctx.user.isOwner) return Errors.forbidden();
  const { id, pid } = await params;
  if (!(await voidPayout(id, pid, ctx.user.id))) return Errors.notFound();
  await prisma.auditEvent.create({ data: { actorId: ctx.user.id, actorRole: 'ADMIN', action: 'FLEET_PAYOUT_VOID', target: id, detail: pid } });
  return apiOk({ ok: true });
}
