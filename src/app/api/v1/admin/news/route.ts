import { apiOk, apiError, Errors } from '@/lib/http';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { sendNews, newsSent, TOWNS, audienceOf } from '@/server/driver-news';
export const dynamic = 'force-dynamic';

// Announcements to drivers (2026-11-30). GET: the sent ones with «read N of M»; POST: send.
export async function GET() {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return apiOk({ items: await newsSent(), towns: TOWNS });
}
export async function POST(req: Request) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const a = audienceOf(b);
  if (!a) return Errors.validation({ audience: 'ALL | CITY | FLEET' });
  const r = await sendNews(ctx.user.id, { ...a, title: String(b.title ?? ''), body: String(b.body ?? ''), important: b.important === true, lang: typeof b.lang === 'string' ? b.lang : null });
  if (!r.ok) return r.code === 'NOBODY' ? apiError(409, 'NOBODY', 'No drivers to send to.') : Errors.validation({ title: 'EMPTY' });
  return apiOk(r, 201);
}
