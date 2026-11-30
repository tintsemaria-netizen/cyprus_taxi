import { apiOk, Errors, requestBaseUrl } from '@/lib/http';
import { requireFleetOwner, isFleetCtx } from '@/server/fleet';
import { createInvite, listInvites } from '@/server/fleet-join';

export const dynamic = 'force-dynamic';

// «Пригласить водителя» (2026-11-30, operator): the fleet owner invites a driver by his phone number.
export async function GET() {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk({ items: await listInvites(ctx.fleet.id) });
}

export async function POST(req: Request) {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let raw: { phone?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await createInvite(ctx.fleet.id, ctx.user.id, typeof raw.phone === 'string' ? raw.phone : '', requestBaseUrl(req));
  if ('error' in r) return Errors.validation({ phone: r.error ?? 'PHONE' });
  return apiOk(r, 201);
}
