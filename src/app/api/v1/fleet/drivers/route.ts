import { apiOk, Errors } from '@/lib/http';
import { prisma } from '@/lib/db';
import { requireFleetOwner, isFleetCtx } from '@/server/fleet';
import { driverFigures } from '@/server/reports/driver-report';

export const dynamic = 'force-dynamic';

// The owner's drivers with today + this week figures (the same tool as the admin's list).
export async function GET() {
  const ctx = await requireFleetOwner();
  if (!isFleetCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  const drivers = await prisma.driver.findMany({
    // Only his current drivers (2026-11-30, operator): a closed account is not listed; its data shows only in his old
    // trips and reports (payouts, figures for past periods).
    where: { fleetId: ctx.fleet.id, active: true },
    include: { user: true, bindings: { where: { endedAt: null }, include: { vehicle: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const figures = await driverFigures(drivers.map((d) => d.id));
  return apiOk({
    drivers: drivers.map((d) => ({
      id: d.id, login: d.user.login.split('~')[0], publicName: d.publicName, phone: d.phone,
      active: d.active && d.user.active, onDuty: d.onDuty,
      vehicle: d.bindings[0] ? { plate: d.bindings[0].vehicle.plate, label: `${d.bindings[0].vehicle.make} ${d.bindings[0].vehicle.model}` } : null,
    })),
    figures,
  });
}
