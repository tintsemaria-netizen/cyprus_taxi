import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { dispatchDetail } from '@/server/views';
import { getSettings } from '@/lib/settings';
import { phoneTail } from '@/server/staff-search';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN', 'DISPATCHER']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const { id } = await params;
  const detail = await dispatchDetail(id);
  if (!detail) return Errors.notFound();
  // The client's number for a dispatcher follows the superadmin's setting (2026-11-29); admins always see it.
  if (ctx.user.role === 'DISPATCHER' && !(await getSettings()).dispatcherClientPhones) return apiOk({ ...detail, phone: phoneTail(detail.phone) ?? '' });
  return apiOk(detail);
}
