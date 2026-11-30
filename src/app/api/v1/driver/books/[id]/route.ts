import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { revokeAccess } from '@/server/driver-books';

export const dynamic = 'force-dynamic';

// The driver takes his accountant's access back (2026-11-30): the link stops working at once.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const { id } = await params;
  return (await revokeAccess(ctx.driver.id, id)) ? apiOk({ ok: true }) : Errors.notFound();
}
