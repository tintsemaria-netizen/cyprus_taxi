import { prisma } from '@/lib/db';
import type { Prisma } from '@prisma/client';

// Temporary block with a reason (2026-11-30, operator mockup s05).
// - Staff close a driver or a client for 1 / 3 / 7 days, until a date, or for good. The reason is required and is
//   shown to the person; the note is for the staff only. Every block stays in the history (who, when, why).
// - A driver goes to SUSPENDED: no duty, no offers, no manual assignment (the existing eligibility rules). A trip in
//   progress is finished; then nothing new comes. When the block ends his former state comes back by itself.
// - A client cannot order (booking / co-rider) while blocked; trips and receipts stay readable.
// The end of a block is applied by the maintenance cycle and also at once whenever the person's state is read.

export type Subject = { driverId: string } | { passengerId: string };
const subj = (s: Subject) => ('driverId' in s ? { driverId: s.driverId } : { passengerId: s.passengerId });
const activeWhere = (now: Date): Prisma.AccessBlockWhereInput => ({ liftedAt: null, OR: [{ until: null }, { until: { gt: now } }] });

export interface BlockView { id: string; reason: string; until: string | null }

/** The block in force now (ends a block whose time is up first). */
export async function activeBlock(s: Subject, now = new Date()): Promise<BlockView | null> {
  await liftExpired(now, s);
  const b = await prisma.accessBlock.findFirst({ where: { ...subj(s), ...activeWhere(now) }, orderBy: { createdAt: 'desc' } });
  return b ? { id: b.id, reason: b.reason, until: b.until?.toISOString() ?? null } : null;
}

export async function blockedPassengerIds(ids: string[], now = new Date()): Promise<Set<string>> {
  const rows = await prisma.accessBlock.findMany({ where: { passengerId: { in: ids }, ...activeWhere(now) }, select: { passengerId: true } });
  return new Set(rows.map((r) => r.passengerId!));
}

export type BlockInput = { days?: number | null; until?: string | null; forever?: boolean; reason: string; note?: string | null };
export type BlockResult = { ok: true; id: string; until: string | null } | { ok: false; code: 'REASON' | 'UNTIL' | 'NOT_FOUND' };

export async function placeBlock(staffId: string, s: Subject, input: BlockInput, now = new Date()): Promise<BlockResult> {
  const reason = (input.reason ?? '').trim().slice(0, 300);
  if (reason.length < 3) return { ok: false, code: 'REASON' };
  let until: Date | null = null;
  if (!input.forever) {
    if (input.days && [1, 3, 7].includes(input.days)) until = new Date(now.getTime() + input.days * 86_400_000);
    else if (input.until) until = new Date(input.until);
    if (!until || Number.isNaN(until.getTime()) || until.getTime() <= now.getTime() || until.getTime() > now.getTime() + 366 * 86_400_000) return { ok: false, code: 'UNTIL' };
  }
  const note = input.note?.trim().slice(0, 500) || null;
  const row = await prisma.$transaction(async (tx) => {
    let prev: string | null = null;
    if ('driverId' in s) {
      const d = await tx.driver.findUnique({ where: { id: s.driverId }, select: { id: true, eligibility: true } });
      if (!d) return null;
      // A new block replaces the one in force; the state to give back stays the one from before any block.
      const cur = await tx.accessBlock.findFirst({ where: { driverId: d.id, liftedAt: null }, orderBy: { createdAt: 'desc' } });
      prev = cur ? cur.prevEligibility : d.eligibility;
      if (cur) await tx.accessBlock.updateMany({ where: { driverId: d.id, liftedAt: null }, data: { liftedAt: now, liftedById: staffId } });
      const busy = await tx.assignment.findFirst({ where: { activeDriverId: d.id }, select: { id: true } });
      await tx.driver.update({ where: { id: d.id }, data: { eligibility: 'SUSPENDED', ...(busy ? {} : { onDuty: false, available: false }) } });
      if (!busy) { const { goOffline } = await import('@/server/driver/duty'); await goOffline(tx, d.id, 'system'); }
      const offers = await tx.driverOffer.findMany({ where: { activeDriverId: d.id, status: 'OFFERED' } });
      for (const o of offers) await tx.driverOffer.update({ where: { id: o.id }, data: { status: 'EXPIRED', respondedAt: now, activeBookingId: null, activeDriverId: null } });
    } else {
      const p = await tx.passenger.findUnique({ where: { id: s.passengerId }, select: { id: true } });
      if (!p) return null;
      await tx.accessBlock.updateMany({ where: { passengerId: p.id, liftedAt: null }, data: { liftedAt: now, liftedById: staffId } });
    }
    return tx.accessBlock.create({ data: { ...subj(s), reason, note, until, prevEligibility: prev, createdById: staffId } });
  });
  if (!row) return { ok: false, code: 'NOT_FOUND' };
  return { ok: true, id: row.id, until: row.until?.toISOString() ?? null };
}

/** End a block now (staff), or because its time is up (staffId null). The driver gets his former state back. */
async function endBlock(id: string, staffId: string | null, now: Date): Promise<boolean> {
  const done = await prisma.$transaction(async (tx) => {
    const b = await tx.accessBlock.findUnique({ where: { id } });
    if (!b || b.liftedAt) return null;
    await tx.accessBlock.update({ where: { id }, data: { liftedAt: now, liftedById: staffId } });
    if (b.driverId) {
      const d = await tx.driver.findUnique({ where: { id: b.driverId }, select: { eligibility: true } });
      if (d?.eligibility === 'SUSPENDED') await tx.driver.update({ where: { id: b.driverId }, data: { eligibility: (b.prevEligibility as 'APPROVED') ?? 'APPROVED' } });
    }
    return b;
  });
  if (done?.driverId) { const { reconcileDocEligibility } = await import('@/server/doc-renewal'); await reconcileDocEligibility(done.driverId).catch(() => {}); }
  return !!done;
}

export async function liftBlock(staffId: string, id: string, now = new Date()): Promise<boolean> {
  return endBlock(id, staffId, now);
}

/** Blocks whose time is up end by themselves (maintenance cycle; also right before a person's state is read). */
export async function liftExpired(now = new Date(), s?: Subject): Promise<number> {
  const due = await prisma.accessBlock.findMany({ where: { liftedAt: null, until: { lte: now }, ...(s ? subj(s) : {}) }, select: { id: true } });
  let n = 0;
  for (const b of due) if (await endBlock(b.id, null, now)) n++;
  return n;
}

export async function blockHistory(s: Subject) {
  const now = new Date();
  await liftExpired(now, s);
  const rows = await prisma.accessBlock.findMany({ where: subj(s), orderBy: { createdAt: 'desc' }, take: 20 });
  const ids = [...new Set(rows.flatMap((r) => [r.createdById, r.liftedById]).filter(Boolean) as string[])];
  const staff = new Map((await prisma.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, displayName: true } })).map((u) => [u.id, u.displayName]));
  return rows.map((r) => ({
    id: r.id, reason: r.reason, note: r.note, createdAt: r.createdAt.toISOString(), until: r.until?.toISOString() ?? null,
    by: staff.get(r.createdById) ?? '—', active: !r.liftedAt && (!r.until || r.until > now),
    endedAt: r.liftedAt?.toISOString() ?? (r.until && r.until <= now ? r.until.toISOString() : null),
    endedBy: r.liftedById ? staff.get(r.liftedById) ?? '—' : null,
  }));
}
