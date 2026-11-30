import { apiOk, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { staffThread, staffReply, staffUpdate } from '@/server/support';
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ id: string }> };
const guard = async () => { const ctx = await requireStaff(['ADMIN']); return isStaffCtx(ctx) ? ctx : (ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden()); };
export async function GET(_req: Request, { params }: P) {
  const ctx = await guard(); if (ctx instanceof Response) return ctx;
  const t = await staffThread((await params).id);
  return t ? apiOk(t) : Errors.notFound();
}
// A reply to the person, or an internal note (internal: true) nobody but the staff sees.
export async function POST(req: Request, { params }: P) {
  const ctx = await guard(); if (ctx instanceof Response) return ctx;
  let b: { body?: unknown; internal?: unknown };
  try { b = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const ok = await staffReply(ctx.user.id, (await params).id, typeof b.body === 'string' ? b.body : '', b.internal === true);
  return ok ? apiOk({ ok: true }) : Errors.validation({ body: 'Empty.' });
}
export async function PATCH(req: Request, { params }: P) {
  const ctx = await guard(); if (ctx instanceof Response) return ctx;
  let b: { status?: unknown; assigneeId?: unknown };
  try { b = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const status = b.status === 'NEW' || b.status === 'IN_PROGRESS' || b.status === 'RESOLVED' ? b.status : undefined;
  const assigneeId = b.assigneeId === null ? null : typeof b.assigneeId === 'string' ? b.assigneeId : undefined;
  return (await staffUpdate((await params).id, { status, assigneeId })) ? apiOk({ ok: true }) : Errors.validation({ _: 'Not allowed.' });
}
