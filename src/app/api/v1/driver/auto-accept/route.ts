import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { prisma } from '@/lib/db';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

// «Автопринятие заказов» (2026-11-28, operator): with it on, the dispatch worker accepts every offer to this driver
// at once (the app rings and says so); he can still release a ride he does not want, as after a tap.
export async function GET() {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const d = await prisma.driver.findUnique({ where: { id: ctx.driver.id }, select: { autoAccept: true } });
  return apiOk({ autoAccept: !!d?.autoAccept });
}

const schema = z.object({ autoAccept: z.boolean() });
export async function PATCH(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let raw: unknown;
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const p = schema.safeParse(raw);
  if (!p.success) return Errors.validation({ autoAccept: 'Must be a boolean.' });
  await prisma.driver.update({ where: { id: ctx.driver.id }, data: { autoAccept: p.data.autoAccept } });
  return apiOk({ autoAccept: p.data.autoAccept });
}
