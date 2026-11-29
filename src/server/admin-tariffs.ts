import { prisma } from '@/lib/db';
import { parseTariffValues, tariffDiff, TARIFF_KEYS, TARIFF_LIMITS, type TariffValues } from '@/lib/tariff-values';
import { activeTariff, DEFAULT_TARIFF_VALUES, loadActiveTariff, regulatedMeter } from '@/server/tariff-store';

// Admin «Тарифы» (2026-11-29, operator). An admin proposes, the superadmin approves; the superadmin's own change is
// active at once. Approvals never block the work (operator): an admin may send any number of proposals one after
// another. A proposal keeps only the numbers it changes, and on approval those numbers are put on top of the tariff
// active at that moment — so approving one never undoes another. Every step stays in the history.

type Patch = Partial<TariffValues>;
interface Diff { key: keyof TariffValues; from: number; to: number }

const names = async (ids: (string | null)[]) => {
  const list = await prisma.staffUser.findMany({ where: { id: { in: ids.filter(Boolean) as string[] } }, select: { id: true, displayName: true } });
  return new Map(list.map((u) => [u.id, u.displayName]));
};
const full = (v: unknown): TariffValues => { const p = parseTariffValues(v); return p.ok ? p.values : { ...DEFAULT_TARIFF_VALUES }; };
const patchOf = (v: unknown): Patch => {
  const o = (v ?? {}) as Record<string, unknown>;
  const out: Patch = {};
  for (const k of TARIFF_KEYS) if (typeof o[k] === 'number') out[k] = o[k] as number;
  return out;
};
const patchDiff = (base: TariffValues, p: Patch): Diff[] =>
  TARIFF_KEYS.filter((k) => p[k] !== undefined).map((k) => ({ key: k, from: base[k], to: p[k] as number }));

export async function tariffPage(isOwner: boolean) {
  await loadActiveTariff();
  const [pendingRows, rows] = await Promise.all([
    prisma.tariffVersion.findMany({ where: { status: 'PROPOSED' }, orderBy: { version: 'asc' } }),
    prisma.tariffVersion.findMany({ where: { status: { not: 'PROPOSED' } }, orderBy: { version: 'desc' }, take: 30 }),
  ]);
  const who = await names([...pendingRows, ...rows].flatMap((r) => [r.proposedById, r.decidedById]));
  const cur = activeTariff();
  // The active tariff just before a row (for «was → became» in the history).
  const before = (version: number) => full(rows.find((x) => x.version < version && x.status !== 'REJECTED')?.values ?? DEFAULT_TARIFF_VALUES);
  return {
    regulated: regulatedMeter(),
    active: { version: cur.version, values: cur.values },
    limits: TARIFF_LIMITS,
    canDecide: isOwner,
    pending: pendingRows.map((r) => ({
      id: r.id, version: r.version, note: r.note, proposedAt: r.proposedAt.toISOString(),
      proposedBy: who.get(r.proposedById) ?? '—', diff: patchDiff(cur.values, patchOf(r.values)),
    })),
    history: rows.map((r) => ({
      id: r.id, version: r.version, status: r.status, note: r.note,
      proposedBy: who.get(r.proposedById) ?? '—', decidedBy: r.decidedById ? who.get(r.decidedById) ?? '—' : null,
      at: (r.activatedAt ?? r.decidedAt ?? r.proposedAt).toISOString(),
      diff: r.status === 'REJECTED' ? patchDiff(before(r.version), patchOf(r.values)) : tariffDiff(before(r.version), full(r.values)),
    })),
  };
}

export type ProposeResult = { ok: true; status: 'PROPOSED' | 'ACTIVE'; version: number } | { ok: false; code: 'FIELD' | 'SAME'; field?: string };

export async function proposeTariff(actorId: string, isOwner: boolean, raw: unknown, note: string | null): Promise<ProposeResult> {
  const p = parseTariffValues(raw);
  if (!p.ok) return { ok: false, code: 'FIELD', field: p.field };
  await loadActiveTariff();
  const changes = tariffDiff(activeTariff().values, p.values);
  if (changes.length === 0) return { ok: false, code: 'SAME' };
  const cleanNote = note?.trim().slice(0, 300) || null;
  if (!isOwner) {
    const patch = Object.fromEntries(changes.map((c) => [c.key, c.to]));
    const row = await prisma.tariffVersion.create({ data: { values: patch, note: cleanNote, proposedById: actorId } });
    return { ok: true, status: 'PROPOSED', version: row.version };
  }
  // The superadmin: active at once. Waiting proposals stay waiting (they are patches; he decides them separately).
  const now = new Date();
  const row = await prisma.$transaction(async (tx) => {
    await tx.tariffVersion.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'SUPERSEDED' } });
    return tx.tariffVersion.create({ data: { values: p.values as object, note: cleanNote, proposedById: actorId, status: 'ACTIVE', decidedById: actorId, decidedAt: now, activatedAt: now } });
  });
  await loadActiveTariff();
  return { ok: true, status: 'ACTIVE', version: row.version };
}

export async function decideTariff(actorId: string, id: string, approve: boolean): Promise<'OK' | 'NOT_FOUND'> {
  const now = new Date();
  const done = await prisma.$transaction(async (tx) => {
    const row = await tx.tariffVersion.findUnique({ where: { id } });
    if (!row || row.status !== 'PROPOSED') return false;
    if (!approve) {
      await tx.tariffVersion.update({ where: { id }, data: { status: 'REJECTED', decidedById: actorId, decidedAt: now } });
      return true;
    }
    // The patch on top of the tariff active right now (read inside the transaction).
    const cur = await tx.tariffVersion.findFirst({ where: { status: 'ACTIVE' }, orderBy: { version: 'desc' } });
    const merged = { ...(cur ? full(cur.values) : { ...DEFAULT_TARIFF_VALUES }), ...patchOf(row.values) };
    const ok = parseTariffValues(merged);
    if (!ok.ok) return false;
    await tx.tariffVersion.updateMany({ where: { status: 'ACTIVE' }, data: { status: 'SUPERSEDED' } });
    // The row now holds the full tariff it made active (the history shows what changed against the one before).
    await tx.tariffVersion.update({ where: { id }, data: { status: 'ACTIVE', values: ok.values as object, decidedById: actorId, decidedAt: now, activatedAt: now } });
    return true;
  });
  if (!done) return 'NOT_FOUND';
  if (approve) await loadActiveTariff();
  return 'OK';
}
