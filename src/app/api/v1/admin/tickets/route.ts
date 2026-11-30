import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { staffList, type StaffFilter } from '@/server/support';
export const dynamic = 'force-dynamic';
// «Обращения» for the admin (2026-11-30).
const F: StaffFilter[] = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'MINE', 'ITEMS'];
export async function GET(req: Request) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const f = F.find((x) => x === new URL(req.url).searchParams.get('filter')) ?? 'NEW';
  return apiOk(await staffList(f, ctx.user.id));
}
