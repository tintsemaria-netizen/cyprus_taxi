import { apiOk, apiError, Errors } from '@/lib/http';
import { getPassenger } from '@/server/passenger';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { createTicket, listMine, threadFor, postMine, escalate, type Actor } from '@/server/support';
import type { TicketKind } from '@prisma/client';

// The same ticket routes for the passenger (/passenger/tickets) and the driver (/driver/tickets) (2026-11-30).
type Who = 'PASSENGER' | 'DRIVER';
async function actor(who: Who): Promise<Actor | Response> {
  if (who === 'PASSENGER') {
    const p = await getPassenger();
    return p ? { type: 'PASSENGER', passengerId: p.id } : Errors.unauthorized();
  }
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return { type: 'DRIVER', driverId: ctx.driver.id };
}
const isRes = (x: unknown): x is Response => x instanceof Response;
const body = async (req: Request) => { try { return (await req.json()) as Record<string, unknown>; } catch { return null; } };
const str = (v: unknown) => (typeof v === 'string' ? v : null);

export function ticketRoutes(who: Who) {
  return {
    async list() {
      const a = await actor(who); if (isRes(a)) return a;
      return apiOk({ items: await listMine(a) });
    },
    async create(req: Request) {
      const a = await actor(who); if (isRes(a)) return a;
      const b = await body(req); if (!b) return Errors.validation({ _: 'Invalid JSON body.' });
      const r = await createTicket(a, {
        kind: String(b.kind) as TicketKind, bookingId: str(b.bookingId), text: str(b.text) ?? '', botTopic: str(b.botTopic), lang: str(b.lang),
        itemWhat: str(b.itemWhat), itemWhere: str(b.itemWhere), itemPickup: str(b.itemPickup), itemPhoto: str(b.itemPhoto),
      });
      if (!r.ok) return apiError(r.status, r.code, r.code);
      return apiOk({ id: r.id }, 201);
    },
    async thread(req: Request, id: string) {
      const a = await actor(who); if (isRes(a)) return a;
      const t = await threadFor(a, id, new URL(req.url).searchParams.get('lang'));
      return t ? apiOk(t) : Errors.notFound();
    },
    async post(req: Request, id: string) {
      const a = await actor(who); if (isRes(a)) return a;
      const b = await body(req); if (!b) return Errors.validation({ _: 'Invalid JSON body.' });
      const r = await postMine(a, id, str(b.body) ?? '', str(b.lang));
      return r.ok ? apiOk({ ok: true }) : apiError(r.status, r.code, r.code);
    },
    async escalate(id: string) {
      const a = await actor(who); if (isRes(a)) return a;
      return (await escalate(a, id)) ? apiOk({ ok: true }) : Errors.notFound();
    },
  };
}
