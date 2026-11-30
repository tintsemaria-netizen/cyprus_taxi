import { apiOk, Errors } from '@/lib/http';
import { getStaff } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isPrivileged, mfaSetupRequired } from '@/server/staff-mfa';
import { ownedFleet } from '@/server/fleet';
import { staffAlerts } from '@/server/staff-alerts';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getStaff();
  if (!ctx) return Errors.unauthorized();
  let driverId: string | null = null;
  if (ctx.user.role === 'DRIVER') {
    const d = await prisma.driver.findUnique({ where: { userId: ctx.user.id } });
    driverId = d?.id ?? null;
  }
  const alerts = await staffAlerts(ctx.user);
  return apiOk({
    id: ctx.user.id, role: ctx.user.role, displayName: ctx.user.displayName, driverId,
    isOwner: ctx.user.role === 'ADMIN' && ctx.user.isOwner, // superadmin: «Бухгалтерия», «Сотрудники», «Изменения» (2026-11-23)
    unreadChanges: alerts.changes,
    pendingApplications: alerts.applications, // «Заявки» red (2026-11-23)
    pendingTariffs: alerts.tariffs,
    newTickets: alerts.tickets, // «Обращения» red (2026-11-30) // «Тарифы» red for the superadmin (2026-11-29)
    docAlerts: alerts.docs, // «Водители» / «Машины» red for documents (2026-11-24)
    fleet: ctx.user.role === 'FLEET_OWNER' || ctx.user.role === 'DRIVER' ? await ownedFleet(ctx.user.id) : null,
    // A system-made password must be replaced first (2026-11-29): the apps show only the «new password» screen.
    mustChangePassword: ctx.user.mustChangePassword,
    // «Глазами водителя» (2026-11-30): who is looking, for the yellow line on top.
    viewAs: ctx.viewAs ? { staffName: ctx.viewAs.staffName, expiresAt: ctx.viewAs.expiresAt } : null,
    mfa: { eligible: isPrivileged(ctx.user), enabled: !!ctx.user.totpEnabledAt, setupRequired: mfaSetupRequired(ctx.user) },
  });
}
