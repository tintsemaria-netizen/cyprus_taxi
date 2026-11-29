import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { decideTariff } from '@/server/admin-tariffs';

export const dynamic = 'force-dynamic';

// The superadmin approves or rejects a waiting tariff (2026-11-29).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  if (!ctx.user.isOwner) return Errors.forbidden();
  const { id } = await params;
  let body: { action?: unknown };
  try { body = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  if (body.action !== 'approve' && body.action !== 'reject') return Errors.validation({ action: 'approve | reject' });
  const r = await decideTariff(ctx.user.id, id, body.action === 'approve');
  if (r === 'NOT_FOUND') return Errors.notFound('This tariff is no longer waiting.');
  return apiOk({ ok: true });
}
