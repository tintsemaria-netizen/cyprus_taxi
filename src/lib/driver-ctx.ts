import { getStaff } from './auth';
import { prisma } from './db';
import { Driver } from '@prisma/client';

// Resolve the authenticated user to their Driver record, or an error code.
export async function requireDriver(): Promise<{ driver: Driver; userId: string; viewing?: boolean } | { error: 401 | 403 }> {
  const ctx = await getStaff();
  if (!ctx) return { error: 401 };
  if (ctx.user.role !== 'DRIVER') return { error: 403 };
  if (ctx.user.mustChangePassword) return { error: 403 }; // a temporary password is replaced first (2026-11-29)
  let driver = await prisma.driver.findUnique({ where: { userId: ctx.user.id } });
  if (!driver || !driver.active) return { error: 403 };
  // A block whose time is up ends right here (2026-11-30): the driver gets his state back at his next request.
  if (driver.eligibility === 'SUSPENDED') {
    const { liftExpired } = await import('@/server/access-blocks');
    if (await liftExpired(new Date(), { driverId: driver.id })) driver = (await prisma.driver.findUnique({ where: { id: driver.id } }))!;
  }
  // viewing = the superadmin looking read-only («Глазами водителя», 2026-11-30): nothing is marked as read.
  return { driver, userId: ctx.user.id, viewing: !!ctx.viewAs };
}

export function isDriverCtx(
  v: { driver: Driver; userId: string; viewing?: boolean } | { error: 401 | 403 },
): v is { driver: Driver; userId: string; viewing?: boolean } {
  return (v as { driver?: Driver }).driver !== undefined;
}
