import { apiOk, Errors } from '@/lib/http';
import { requireFleetOwner, isFleetCtx } from '@/server/fleet';
import { revokeInvite } from '@/server/fleet-join';

export const dynamic = 'force-dynamic';

// Cancel an invitation that has not been used yet (2026-11-30).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const { id } = await params;
  return (await revokeInvite(ctx.fleet.id, id)) ? apiOk({ ok: true }) : Errors.notFound();
}
