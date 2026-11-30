import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { liftBlock } from '@/server/access-blocks';
export const dynamic = 'force-dynamic';
// Open access now (2026-11-30): the block ends before its time.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return (await liftBlock(ctx.user.id, (await params).id)) ? apiOk({ ok: true }) : Errors.notFound();
}
