import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { tariffPage, proposeTariff } from '@/server/admin-tariffs';

export const dynamic = 'force-dynamic';

// Admin «Тарифы» (2026-11-29). GET: the page; POST: an admin's proposal / the superadmin's change (active at once).
export async function GET() {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk(await tariffPage(!!ctx.user.isOwner));
}

export async function POST(req: Request) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let body: { values?: unknown; note?: unknown };
  try { body = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await proposeTariff(ctx.user.id, !!ctx.user.isOwner, body.values, typeof body.note === 'string' ? body.note : null);
  if (!r.ok) {
    if (r.code === 'FIELD') return Errors.validation({ [r.field ?? '_']: 'Out of range.' });
    if (r.code === 'SAME') return Errors.validation({ _: 'Nothing changed.' });
    return Errors.conflict('A tariff is already waiting for approval.');
  }
  return apiOk(r);
}
