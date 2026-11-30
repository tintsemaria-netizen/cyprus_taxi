import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { markNewsRead } from '@/server/driver-news';
export const dynamic = 'force-dynamic';
// «Read ✓» (2026-11-30): the admin sees who read it.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return (await markNewsRead(ctx.driver.id, (await params).id)) ? apiOk({ ok: true }) : Errors.notFound();
}
