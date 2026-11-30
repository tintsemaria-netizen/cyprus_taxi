import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { recordPulse, type GpsState } from '@/server/trip-gps';

export const dynamic = 'force-dynamic';

// Driver app heartbeat on a trip (2026-11-30), every 5 s with or without a GPS fix: { gps: ok | off | nofix }.
// It tells «location switched off» (OFF) from «no contact with the phone» (SILENT) — src/server/trip-gps.ts.
export async function POST(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const b = (await req.json().catch(() => null)) as { gps?: unknown } | null;
  const gps: GpsState = b?.gps === 'off' || b?.gps === 'nofix' ? b.gps : 'ok';
  await recordPulse(ctx.driver.id, gps);
  return apiOk({ ok: true });
}
