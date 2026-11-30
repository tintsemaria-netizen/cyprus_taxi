import { randomUUID } from 'crypto';
import { z } from 'zod';
import { apiOk, Errors } from '@/lib/http';
import { requireDriver, isDriverCtx } from '@/lib/driver-ctx';
import { prisma } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

// Positions the driver's phone kept while it had no internet (2026-11-30), sent when the connection is back.
// They go only into the GPS history (route, meter check, gap cover) — never into the live position.
const schema = z.object({
  samples: z.array(z.object({
    lat: z.number().finite().min(-90).max(90), lng: z.number().finite().min(-180).max(180),
    accuracyM: z.number().finite().min(0).max(100000), speed: z.number().finite().min(0).max(200).optional(),
    heading: z.number().finite().min(0).max(360).optional(),
    sampledAt: z.string().datetime(), gpsSession: z.string().min(8).max(64), sequence: z.number().int().min(0),
  })).min(1).max(500),
});

export async function POST(req: Request) {
  const ctx = await requireDriver();
  if (!isDriverCtx(ctx)) return Errors.unauthorized();
  const rl = await rateLimit('gps-backlog', ctx.driver.id, 30, 60);
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Errors.validation({ _: 'samples are required.' });
  const now = Date.now();
  const ok = parsed.data.samples.filter((s) => { const t = Date.parse(s.sampledAt); return t <= now + 60_000 && t >= now - 6 * 3600_000; });
  // The ride each point belongs to: the one in progress at that moment (TRIP_STARTED … end), if any.
  const asg = await prisma.assignment.findMany({ where: { driverId: ctx.driver.id, assignedAt: { gte: new Date(now - 8 * 3600_000) } }, select: { bookingId: true, assignedAt: true, endedAt: true } });
  const rideAt = (t: number) => asg.find((a) => a.assignedAt.getTime() <= t && (!a.endedAt || a.endedAt.getTime() >= t))?.bookingId ?? null;
  let saved = 0;
  for (const s of ok) {
    const at = new Date(s.sampledAt);
    saved += await prisma.$executeRaw`
      INSERT INTO "GpsSample" (id, "driverId", "gpsSession", sequence, lat, lng, "accuracyM", heading, speed, "sampledAt", "receivedAt", "bookingId", "createdAt")
      VALUES (${randomUUID()}, ${ctx.driver.id}, ${s.gpsSession}, ${s.sequence}, ${s.lat}, ${s.lng}, ${s.accuracyM}, ${s.heading ?? null}, ${s.speed ?? null}, ${at}, now(), ${rideAt(at.getTime())}, now())
      ON CONFLICT ("driverId", "gpsSession", sequence) DO NOTHING`;
  }
  return apiOk({ saved });
}
