import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { recipientIds, audienceOf } from '@/server/driver-news';
export const dynamic = 'force-dynamic';
// «Will get: N drivers» before sending (2026-11-30).
export async function GET(req: Request) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const a = audienceOf(Object.fromEntries(new URL(req.url).searchParams));
  return apiOk({ count: a ? (await recipientIds(a)).length : 0 });
}
