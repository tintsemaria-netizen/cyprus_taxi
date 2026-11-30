import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { newsForDriver } from '@/server/driver-news';
export const dynamic = 'force-dynamic';
// The driver's announcements (2026-11-30), in his language (?lang=).
export async function GET(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk({ items: await newsForDriver(ctx.driver.id, new URL(req.url).searchParams.get('lang')) });
}
