import { prisma } from '@/lib/db';
import type { StaffUser } from '@prisma/client';

/** Driver applications waiting for an admin (submitted or being reviewed) — «Заявки» is red (2026-11-23). */
export const PENDING_APPLICATION = ['SUBMITTED', 'IN_REVIEW'] as const;

/** What makes the admin menu red: waiting applications (every admin) and unchecked changes (owner only). */
export async function staffAlerts(user: StaffUser) {
  if (user.role !== 'ADMIN') return { applications: 0, changes: 0, last: null, docs: null, tariffs: 0, tickets: 0 };
  const owner = user.isOwner;
  const { docMenuCounts } = await import('@/server/doc-renewal');
  const [applications, changes, last, docs, tariffs, tickets] = await Promise.all([
    prisma.driverApplication.count({ where: { status: { in: [...PENDING_APPLICATION] } } }),
    owner ? prisma.staffAction.count({ where: { seenAt: null } }) : 0,
    owner ? prisma.staffAction.findFirst({ where: { seenAt: null }, orderBy: { createdAt: 'desc' } }) : null,
    // Driver documents (2026-11-24): expiring / expired / a new one to check — «Водители» and «Машины» red.
    docMenuCounts(),
    // Admin «Тарифы» (2026-11-29): a tariff waiting for the superadmin's approval — «Цены» red for him.
    owner ? prisma.tariffVersion.count({ where: { status: 'PROPOSED' } }) : 0,
    // «Обращения» (2026-11-30): new tickets waiting for a person.
    prisma.supportTicket.count({ where: { status: 'NEW', needsStaff: true } }),
  ]);
  return { applications, changes, last, docs, tariffs, tickets };
}
