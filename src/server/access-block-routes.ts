import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { placeBlock, blockHistory, type Subject } from '@/server/access-blocks';

// Admin: a driver's / a client's blocks (2026-11-30). GET = history, POST = close access.
export function blockRoutes(kind: 'driver' | 'passenger') {
  const subject = (id: string): Subject => (kind === 'driver' ? { driverId: id } : { passengerId: id });
  return {
    async GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
      const ctx = await requireStaff(['ADMIN']);
      if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
      return apiOk({ items: await blockHistory(subject((await params).id)) });
    },
    async POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
      const ctx = await requireStaff(['ADMIN']);
      if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
      let b: Record<string, unknown>;
      try { b = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
      const r = await placeBlock(ctx.user.id, subject((await params).id), {
        days: typeof b.days === 'number' ? b.days : null, until: typeof b.until === 'string' ? b.until : null, forever: b.forever === true,
        reason: typeof b.reason === 'string' ? b.reason : '', note: typeof b.note === 'string' ? b.note : null,
      });
      if (!r.ok) return r.code === 'NOT_FOUND' ? Errors.notFound() : Errors.validation({ [r.code === 'REASON' ? 'reason' : 'until']: r.code });
      return apiOk(r);
    },
  };
}
