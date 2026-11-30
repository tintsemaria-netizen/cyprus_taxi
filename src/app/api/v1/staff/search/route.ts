import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireStaff, isStaffCtx } from '@/lib/auth';
import { staffSearch } from '@/server/staff-search';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// Staff search «🔍» (2026-11-29). Admin and dispatcher; the fleet owner has none (operator).
// A search that finds people is written to the audit log (who searched, how many found — not the text).
export async function GET(req: Request) {
  const ctx = await requireStaff(['ADMIN', 'DISPATCHER']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const role = ctx.user.role as 'ADMIN' | 'DISPATCHER';
  const sp = new URL(req.url).searchParams;
  const q = sp.get('q') ?? '';
  // The next part of one kind when the list in the window is scrolled to its end (2026-11-29).
  const KINDS = ['booking', 'driver', 'passenger', 'vehicle', 'fleet', 'application', 'zone', 'ticket', 'news', 'staff'] as const;
  const kind = KINDS.find((k) => k === sp.get('kind'));
  const page = kind ? { kind, offset: Number(sp.get('offset')) || 0 } : undefined;
  const s = role === 'DISPATCHER' ? await getSettings() : null;
  const res = await staffSearch(role, q, role === 'ADMIN' && ctx.user.isOwner,
    { drivers: !!s?.dispatcherDriverPhones, clients: !!s?.dispatcherClientPhones }, page);
  const people = res.groups.filter((g) => g.kind === 'driver' || g.kind === 'passenger' || g.kind === 'application').reduce((a, g) => a + g.hits.length, 0);
  if (people > 0 && !page) {
    await prisma.auditEvent.create({ data: { actorId: ctx.user.id, actorRole: role, action: 'STAFF_SEARCH', detail: `people ${people}` } }).catch(() => {});
  }
  return apiOk(res);
}
