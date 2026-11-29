import { prisma } from '@/lib/db';
import { parseTariffValues, tariffDiff, TARIFF_LIMITS, type TariffValues } from '@/lib/tariff-values';
import { activeTariff, DEFAULT_TARIFF_VALUES, loadActiveTariff, regulatedMeter } from '@/server/tariff-store';

// Admin «Тарифы» (2026-11-29, operator): an admin proposes, the superadmin approves; the superadmin's own change is
// active at once. One proposal waits at a time. Every step stays in the history (who, when, old → new).

const names = async (ids: (string | null)[]) => {
  const list = await prisma.staffUser.findMany({ where: { id: { in: ids.filter(Boolean) as string[] } }, select: { id: true, displayName: true } });
  return new Map(list.map((u) => [u.id, u.displayName]));
};
const vals = (v: unknown): TariffValues => { const p = parseTariffValues(v); return p.ok ? p.values : { ...DEFAULT_TARIFF_VALUES }; };

export async function tariffPage(isOwner: boolean) {
  await loadActiveTariff();
  const rows = await prisma.tariffVersion.findMany({ orderBy: { version: 'desc' }, take: 30 });
  const who = await names(rows.flatMap((r) => [r.proposedById, r.decidedById]));
  const cur = activeTariff();
  const pending = rows.find((r) => r.status === 'PROPOSED');
  return {
    regulated: regulatedMeter(),
    active: { version: cur.version, values: cur.values },
    limits: TARIFF_LIMITS,
    canDecide: isOwner,
    pending: pending ? {
      id: pending.id, version: pending.version, note: pending.note, proposedAt: pending.proposedAt.toISOString(),
      proposedBy: who.get(pending.proposedById) ?? '—', values: vals(pending.values), diff: tariffDiff(cur.values, vals(pending.values)),
    } : null,
    history: rows.filter((r) => r.status !== 'PROPOSED').map((r) => ({
      id: r.id, version: r.version, status: r.status, note: r.note,
      proposedBy: who.get(r.proposedById) ?? '—', decidedBy: r.decidedById ? who.get(r.decidedById) ?? '—' : null,
      at: (r.activatedAt ?? r.decidedAt ?? r.proposedAt).toISOString(),
      diff: tariffDiff(vals((rows.find((x) => x.version < r.version && x.status !== 'PROPOSED' && x.status !== 'REJECTED')?.values) ?? DEFAULT_TARIFF_VALUES), vals(r.values)),
    })),
  };
}

export type ProposeResult = { ok: true; status: 'PROPOSED' | 'ACTIVE'; version: number } | { ok: false; code: 'FIELD' | 'SAME' | 'PENDING'; field?: string };

export async function proposeTariff(actorId: string, isOwner: boolean, raw: unknown, note: string | null): Promise<ProposeResult> {
  const p = parseTariffValues(raw);
  if (!p.ok) return { ok: false, code: 'FIELD', field: p.field };
  await loadActiveTariff();
  if (tariffDiff(activeTariff().values, p.values).length === 0) return { ok: false, code: 'SAME' };
  const cleanNote = note?.trim().slice(0, 300) || null;
  try {
    const row = await prisma.$transaction(async (tx) => {
      if (!isOwner) {
        if (await tx.tariffVersion.findFirst({ where: { status: 'PROPOSED' }, select: { id: true } })) return null;
        return tx.tariffVersion.create({ data: { values: p.values as object, note: cleanNote, proposedById: actorId } });
      }
      // The superadmin: active at once; a waiting proposal from an admin is closed as rejected (his change replaces it).
      const now = new Date();
      await tx.tariffVersion.updateMany({ where: { status: 'PROPOSED' }, data: { status: 'REJECTED', decidedById: actorId, decidedAt: now } });
      await tx.tariffVersion.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'SUPERSEDED' } });
      return tx.tariffVersion.create({ data: { values: p.values as object, note: cleanNote, proposedById: actorId, status: 'ACTIVE', decidedById: actorId, decidedAt: now, activatedAt: now } });
    });
    if (!row) return { ok: false, code: 'PENDING' };
    if (row.status === 'ACTIVE') await loadActiveTariff();
    return { ok: true, status: row.status as 'PROPOSED' | 'ACTIVE', version: row.version };
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return { ok: false, code: 'PENDING' }; // a second proposal at the same moment
    throw e;
  }
}

export async function decideTariff(actorId: string, id: string, approve: boolean): Promise<'OK' | 'NOT_FOUND'> {
  const now = new Date();
  const done = await prisma.$transaction(async (tx) => {
    const row = await tx.tariffVersion.findUnique({ where: { id } });
    if (!row || row.status !== 'PROPOSED') return false;
    if (approve) {
      await tx.tariffVersion.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'SUPERSEDED' } });
      await tx.tariffVersion.update({ where: { id }, data: { status: 'ACTIVE', decidedById: actorId, decidedAt: now, activatedAt: now } });
    } else {
      await tx.tariffVersion.update({ where: { id }, data: { status: 'REJECTED', decidedById: actorId, decidedAt: now } });
    }
    return true;
  });
  if (!done) return 'NOT_FOUND';
  if (approve) await loadActiveTariff();
  return 'OK';
}
