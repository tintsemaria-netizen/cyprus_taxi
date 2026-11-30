import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { newsUnreadDrivers } from '@/server/driver-news';
export const dynamic = 'force-dynamic';
// Who has not read an announcement yet (2026-11-30).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk({ unread: await newsUnreadDrivers((await params).id) });
}
