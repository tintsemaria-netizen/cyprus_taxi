import { apiOk, Errors, requestBaseUrl } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { listAccess, grantAccess, MAX_ACCOUNTANTS } from '@/server/driver-books';
import { getRequestLocale } from '@/i18n/server';

export const dynamic = 'force-dynamic';

// «Мой бухгалтер» (2026-11-30): who may read this driver's figures. GET — the list; POST {email} — a new access.
export async function GET() {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk({ items: await listAccess(ctx.driver.id), max: MAX_ACCOUNTANTS });
}

export async function POST(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let raw: { email?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await grantAccess(ctx.driver.id, typeof raw.email === 'string' ? raw.email : '', await getRequestLocale(), requestBaseUrl(req));
  if ('error' in r) return Errors.validation({ email: r.error ?? 'EMAIL' });
  return apiOk(r, 201);
}
