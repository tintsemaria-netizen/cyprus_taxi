import { apiOk, Errors } from '@/lib/http';
import { requireFleetOwner, isFleetCtx } from '@/server/fleet';
import { fleetPayouts, setFleetPayTo } from '@/server/fleet-payouts';
import { driverWindow } from '@/server/driver/window';

export const dynamic = 'force-dynamic';

// «Выплаты картой» (2026-11-30): the fleet owner's card money for a period (?from=YYYY-MM-DD&to=YYYY-MM-DD, both days
// included, at most a year). PATCH {iban, ibanHolder} — where it is paid.
export async function GET(req: Request) {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const u = new URL(req.url);
  const w = driverWindow('custom', u.searchParams.get('from'), u.searchParams.get('to'));
  return apiOk(await fleetPayouts(ctx.fleet.id, w.from, w.to));
}

export async function PATCH(req: Request) {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  let raw: { iban?: unknown; ibanHolder?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await setFleetPayTo(ctx.fleet.id, raw.iban, raw.ibanHolder);
  return 'error' in r ? Errors.validation({ iban: 'IBAN' }) : apiOk({ ok: true });
}
